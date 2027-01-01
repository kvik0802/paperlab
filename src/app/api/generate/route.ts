import { randomUUID } from "node:crypto";
import { arxivLabId, fetchArxivPdfBase64, parseArxivId } from "@/lib/arxiv";
import { buildLab, extractFromPdf, hasGeminiKey, repairLab } from "@/lib/gemini";
import { getLab, saveLab } from "@/lib/store";
import { verifyLab } from "@/lib/simulate-server";
import type { LabBundle } from "@/lib/types";

/**
 * POST /api/generate  { arxivId?: string, pdfBase64?: string, force?: boolean }
 *
 * Streams pipeline progress as Server-Sent Events:
 *   data: {"stage":"fetching"|"extracting"|"building"|"verifying"|"repairing"|"done"|"error", ...}
 *
 * Pipeline: fetch PDF → extract claims/params (Gemini, document + JSON schema)
 * → build simulator (Gemini) → verify against paper claims (sandboxed VM)
 * → repair loop (≤3 attempts) → save lab.
 */

const MAX_ATTEMPTS = 3;
const RATE_LIMIT = 6; // generations per minute per IP
const RATE_WINDOW_MS = 60_000;
const hits = new Map<string, number[]>();

function rateLimited(ip: string): boolean {
  const now = Date.now();
  const list = (hits.get(ip) ?? []).filter((t) => now - t < RATE_WINDOW_MS);
  const limited = list.length >= RATE_LIMIT;
  if (!limited) list.push(now);
  hits.set(ip, list);
  return limited;
}

type StageEvent =
  | { stage: "fetching" | "extracting" | "building" | "verifying"; message: string; attempt?: number }
  | { stage: "repairing"; message: string; attempt: number; passed: number; total: number }
  | { stage: "done"; labId: string; cached?: boolean; passed: number; total: number }
  | { stage: "error"; message: string };

export async function POST(request: Request) {
  const encoder = new TextEncoder();
  let controllerRef: ReadableStreamDefaultController<Uint8Array> | null = null;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controllerRef = controller;
    },
  });

  const send = (event: StageEvent) => {
    controllerRef?.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
  };
  const close = () => {
    try {
      controllerRef?.close();
    } catch {
      /* already closed */
    }
  };

  void (async () => {
    try {
      const ip =
        request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
        request.headers.get("cf-connecting-ip") ??
        "local";
      if (rateLimited(ip)) {
        send({
          stage: "error",
          message: "Too many generations in the last minute — please wait a moment and retry.",
        });
        return;
      }

      const body = (await request.json().catch(() => null)) as {
        arxivId?: string;
        pdfBase64?: string;
        force?: boolean;
      } | null;
      if (!body) {
        send({ stage: "error", message: "Invalid request body." });
        return;
      }

      if (!hasGeminiKey()) {
        send({
          stage: "error",
          message:
            "The server has no Gemini API key configured. Add GEMINI_API_KEY to .env.local (see .env.example), or explore a gallery lab below.",
        });
        return;
      }

      // --- Resolve source PDF + lab id ---------------------------------
      let pdfBase64: string | undefined;
      let labId: string;
      let arxivId: string | undefined;
      let sourceType: LabBundle["sourceType"];

      if (body.arxivId) {
        const parsed = parseArxivId(body.arxivId);
        if (!parsed) {
          send({ stage: "error", message: "Could not find an arXiv id in that input. Try e.g. 1706.03762." });
          return;
        }
        arxivId = parsed;
        labId = arxivLabId(parsed);
        sourceType = "arxiv";

        if (!body.force) {
          const cached = getLab(labId);
          if (cached?.verification) {
            send({
              stage: "done",
              labId,
              cached: true,
              passed: cached.verification.passedCount,
              total: cached.verification.total,
            });
            return;
          }
        }
      } else if (body.pdfBase64) {
        labId = `upload-${randomUUID().slice(0, 8)}`;
        sourceType = "upload";
        pdfBase64 = body.pdfBase64;
      } else {
        send({ stage: "error", message: "Provide an arXiv id/link or upload a PDF." });
        return;
      }

      // --- Stage: fetch -------------------------------------------------
      if (!pdfBase64) {
        send({ stage: "fetching", message: `Downloading arXiv:${arxivId}…` });
        pdfBase64 = await fetchArxivPdfBase64(arxivId!);
      }

      // --- Stage: extract -----------------------------------------------
      send({ stage: "extracting", message: "Gemini is reading the paper — extracting claims and parameters with page citations…" });
      const extraction = await extractFromPdf(pdfBase64);

      // Universal extraction: any paper with reported numbers becomes a
      // lab — a simulation if it has a model/process, otherwise an
      // explorer over its reported results. Only a paper with literally
      // no numeric content (no claims AND no parameters) cannot be labbed.
      if (extraction.claims.length === 0 && extraction.parameters.length === 0) {
        send({
          stage: "error",
          message:
            extraction.notSimulatableReason ||
            `"${extraction.title}" doesn't appear to contain any reported numeric results PaperLab can extract. Try a paper with measurements, benchmarks, equations, or other reported quantities.`,
        });
        return;
      }

      send({
        stage: "extracting",
        message: `Extracted ${extraction.claims.length} claims and ${extraction.parameters.length} parameters from "${extraction.title}".`,
      });

      // --- Stages: build → verify → repair ------------------------------
      let best: { bundle: LabBundle; passed: number } | null = null;

      for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
        send({
          stage: attempt === 1 ? "building" : "repairing",
          message:
            attempt === 1
              ? "Gemini is building the interactive model…"
              : `Repair attempt ${attempt}: fixing the model against the paper's numbers…`,
          attempt,
          ...(attempt > 1 && best
            ? { passed: best.passed, total: best.bundle.verification?.total ?? 0 }
            : {}),
        } as StageEvent);

        let built;
        try {
          built =
            attempt === 1 || !best
              ? await buildLab(extraction)
              : await repairLab({
                  extraction,
                  manifest: best.bundle.manifest,
                  code: best.bundle.simulatorCode,
                  report: best.bundle.verification!,
                });
        } catch (err) {
          // A crashed build/repair (truncation, schema drift) must never
          // lose a lab we already have. Keep the best bundle and finish,
          // or retry the build if we have nothing yet.
          const msg = err instanceof Error ? err.message : String(err);
          if (best) {
            send({
              stage: "repairing",
              message: `Attempt ${attempt} hit an error (${msg.slice(0, 120)}). Keeping the best lab so far (${best.passed}/${best.bundle.verification?.total ?? 0}).`,
              attempt,
              passed: best.passed,
              total: best.bundle.verification?.total ?? 0,
            });
            break;
          }
          if (attempt === MAX_ATTEMPTS) throw err;
          send({
            stage: "repairing",
            message: `Attempt ${attempt} failed (${msg.slice(0, 120)}). Retrying…`,
            attempt,
            passed: 0,
            total: 0,
          });
          continue;
        }

        send({
          stage: "verifying",
          message: "Running the model at the paper's own values and checking every claim…",
          attempt,
        });

        const verification = verifyLab(
          built.simulatorCode,
          built.manifest,
          extraction.claims,
          attempt,
        );

        const bundle: LabBundle = {
          id: labId,
          sourceType,
          arxivId,
          extraction,
          manifest: built.manifest,
          simulatorCode: built.simulatorCode,
          verification,
          createdAt: new Date().toISOString(),
        };

        if (!best || verification.passedCount > best.passed) {
          best = { bundle, passed: verification.passedCount };
        }

        if (verification.total > 0 && verification.passedCount === verification.total) {
          break;
        }
      }

      if (!best) throw new Error("Generation produced no lab.");

      saveLab(best.bundle);
      send({
        stage: "done",
        labId,
        passed: best.bundle.verification?.passedCount ?? 0,
        total: best.bundle.verification?.total ?? 0,
      });
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      const message = /429|requests per day|rate limit/i.test(raw)
        ? "The free-tier daily API limit was reached for this model. The lab generation could not finish — please explore a gallery lab meanwhile, or try again after the daily reset (midnight Pacific). Finished labs are cached and always available."
        : raw;
      send({ stage: "error", message });
    } finally {
      close();
    }
  })();

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
