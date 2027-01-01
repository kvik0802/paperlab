"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FileText,
  Link2,
  Loader2,
  Upload,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { GuideBot, type BotMood } from "./GuideBot";

interface StageLine {
  stage: string;
  message: string;
  attempt?: number;
}

const STAGE_ORDER = ["fetching", "extracting", "building", "verifying", "repairing"];

function stageState(stage: string, lines: StageLine[], busy: boolean): "done" | "active" | "todo" {
  const seen = lines.some((l) => l.stage === stage);
  const laterSeen = lines.some(
    (l) => STAGE_ORDER.indexOf(l.stage) > STAGE_ORDER.indexOf(stage),
  );
  if (laterSeen) return "done";
  if (seen && busy) return "active";
  if (seen) return "done";
  return "todo";
}

export function PaperForm() {
  const router = useRouter();
  const [mode, setMode] = useState<"arxiv" | "upload">("arxiv");
  const [arxivInput, setArxivInput] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [force, setForce] = useState(false);
  const [busy, setBusy] = useState(false);
  const [lines, setLines] = useState<StageLine[]>([]);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function readAll(stream: ReadableStream<Uint8Array>, onEvent: (line: StageLine & { labId?: string }) => boolean) {
    const reader = stream.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const chunks = buffer.split("\n\n");
      buffer = chunks.pop() ?? "";
      for (const chunk of chunks) {
        const dataLine = chunk.split("\n").find((l) => l.startsWith("data:"));
        if (!dataLine) continue;
        try {
          const parsed = JSON.parse(dataLine.slice(5).trim());
          if (onEvent(parsed)) return; // terminal event handled
        } catch {
          /* ignore partial */
        }
      }
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setLines([]);
    setError(null);

    let payload: { arxivId?: string; pdfBase64?: string; force?: boolean };

    if (mode === "arxiv") {
      if (!arxivInput.trim()) {
        setError("Paste an arXiv id or link first — e.g. 1706.03762.");
        return;
      }
      payload = { arxivId: arxivInput.trim(), force };
    } else {
      if (!file) {
        setError("Choose a PDF to upload.");
        return;
      }
      if (file.size > 18 * 1024 * 1024) {
        setError("PDF is larger than 18 MB. Try a shorter paper.");
        return;
      }
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = reader.result as string;
          resolve(result.split(",")[1] ?? "");
        };
        reader.onerror = () => reject(new Error("Could not read that file."));
        reader.readAsDataURL(file);
      });
      payload = { pdfBase64: base64 };
    }

    setBusy(true);
    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.body) throw new Error("No response from the server.");

      let navigated = false;
      await readAll(res.body, (evt) => {
        if (evt.stage === "error") {
          setError(evt.message);
          setLines((l) => [...l, { stage: "error", message: evt.message }]);
          return true;
        }
        setLines((l) => [...l, { stage: evt.stage, message: evt.message, attempt: evt.attempt }]);
        if (evt.stage === "done" && evt.labId) {
          navigated = true;
          router.push(`/lab/${evt.labId}`);
          return true;
        }
        return false;
      });
      void navigated;
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  const stepper = [
    { id: "fetching", label: "Fetch paper" },
    { id: "extracting", label: "Extract claims" },
    { id: "building", label: "Build lab" },
    { id: "verifying", label: "Verify vs paper" },
    { id: "repairing", label: "Self-repair" },
  ];

  return (
    <div className="w-full max-w-2xl">
      <div className="rounded-2xl border border-white/10 bg-[#101614]/90 p-4 shadow-2xl shadow-black/40 sm:p-5">
        {/* Mode tabs */}
        <div className="mb-4 flex gap-2">
          <button
            type="button"
            onClick={() => setMode("arxiv")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition",
              mode === "arxiv"
                ? "bg-teal-300 text-zinc-950"
                : "bg-white/5 text-zinc-300 hover:bg-white/10",
            )}
          >
            <Link2 className="h-4 w-4" /> arXiv link
          </button>
          <button
            type="button"
            onClick={() => setMode("upload")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition",
              mode === "upload"
                ? "bg-teal-300 text-zinc-950"
                : "bg-white/5 text-zinc-300 hover:bg-white/10",
            )}
          >
            <Upload className="h-4 w-4" /> Upload PDF
          </button>
        </div>

        <div className="mb-4 border-b border-white/10 pb-4">
          <GuideBot
            compact
            mood={(error ? "warning" : busy ? "thinking" : "idle") as BotMood}
            message={
              error ??
              lines[lines.length - 1]?.message ??
              "Paste an arXiv link or upload a PDF — I'll read it, rebuild its model as a lab, and prove it reproduces the paper's numbers."
            }
          />
        </div>

        <form onSubmit={submit} className="space-y-3">
          {mode === "arxiv" ? (
            <div className="flex gap-2">
              <input
                value={arxivInput}
                onChange={(e) => setArxivInput(e.target.value)}
                placeholder="https://arxiv.org/abs/1706.03762  or just 1706.03762"
                className="min-w-0 flex-1 rounded-xl border border-white/10 bg-black/40 px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-teal-300/50 focus:outline-none"
                disabled={busy}
              />
              <button
                type="submit"
                disabled={busy}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-teal-300 px-4 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-teal-200 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
                Build lab
              </button>
            </div>
          ) : (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-dashed border-white/20 bg-black/40 px-3.5 py-2.5 text-sm text-zinc-300 transition hover:border-teal-300/50"
                disabled={busy}
              >
                <FileText className="h-4 w-4 shrink-0 text-teal-300" />
                <span className="truncate">
                  {file ? file.name : "Choose a paper PDF (max 18 MB)"}
                </span>
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="application/pdf"
                className="hidden"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
              <button
                type="submit"
                disabled={busy}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-teal-300 px-4 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-teal-200 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
                Build lab
              </button>
            </div>
          )}

          {mode === "arxiv" && (
            <label className="flex cursor-pointer items-center gap-2 text-xs text-zinc-500">
              <input
                type="checkbox"
                checked={force}
                onChange={(e) => setForce(e.target.checked)}
                className="accent-teal-300"
                disabled={busy}
              />
              Regenerate even if this paper already has a lab (cached labs open instantly)
            </label>
          )}
        </form>

        {/* Pipeline stepper */}
        {(busy || lines.length > 0) && (
          <div className="mt-4 border-t border-white/10 pt-4">
            <ol className="mb-3 flex flex-wrap gap-x-4 gap-y-1.5">
              {stepper.map((s) => {
                const state = stageState(s.id, lines, busy);
                return (
                  <li
                    key={s.id}
                    className={cn(
                      "inline-flex items-center gap-1.5 text-xs font-medium",
                      state === "done" && "text-emerald-300",
                      state === "active" && "text-teal-200",
                      state === "todo" && "text-zinc-600",
                    )}
                  >
                    {state === "done" ? (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    ) : state === "active" ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <span className="inline-block h-3.5 w-3.5 rounded-full border border-current" />
                    )}
                    {s.label}
                  </li>
                );
              })}
            </ol>
            <ul className="max-h-40 space-y-1 overflow-y-auto text-xs leading-relaxed text-zinc-400">
              {lines.map((l, i) => (
                <li key={i} className={l.stage === "error" ? "text-red-300" : ""}>
                  {l.message}
                </li>
              ))}
            </ul>
          </div>
        )}

        {error && !lines.some((l) => l.stage === "error") && (
          <p className="mt-3 flex items-start gap-2 rounded-lg border border-red-400/30 bg-red-400/10 px-3 py-2 text-xs text-red-200">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {error}
          </p>
        )}
      </div>
      <p className="mt-3 text-center text-xs text-zinc-500">
        Generation calls the Gemini API at runtime on your paper. Canonical
        gallery labs below run entirely in your browser.
      </p>
    </div>
  );
}
