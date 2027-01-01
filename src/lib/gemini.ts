import { GoogleGenAI } from "@google/genai";
import {
  ASK_JSON_SCHEMA,
  AskResultSchema,
  BUILD_JSON_SCHEMA,
  BuildSchema,
  EXTRACTION_JSON_SCHEMA,
  ExtractionSchema,
  type AskResult,
  type BuildResult,
  type Extraction,
  type LabManifest,
  type VerificationReport,
} from "./types";
import { verificationDiffs } from "./simulate-server";

/**
 * Model ids verified against the installed SDK (@google/genai 3.x) and the
 * official Builder Guide. Override with GEMINI_MODEL if your project
 * has different access. Default is the model used in the SDK README.
 */
export const MODEL = process.env.GEMINI_MODEL ?? "gemini-4-helium";

/**
 * Fast model for interactive calls (ask-the-lab). Probed live 2027-01-01:
 * gemini-4-hydrogen ~109s, gemini-4-helium ~22s, gemini-3.5-flash-lite
 * ~5s on a trivial structured prompt. Routing keeps the UI responsive
 * while extraction/build keep the strong reasoning model.
 */
export const FAST_MODEL =
  process.env.GEMINI_FAST_MODEL ?? "gemini-3.5-flash-lite";

let client: GoogleGenAI | null = null;

export function getGemini(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      "GEMINI_API_KEY is not set. Create a key at https://aistudio.google.com/apikey and put it in .env.local (see .env.example).",
    );
  }
  if (!client) client = new GoogleGenAI({ apiKey });
  return client;
}

export function hasGeminiKey(): boolean {
  const key = process.env.GEMINI_API_KEY;
  return Boolean(key) && key !== "your_key_here";
}

async function createJson(params: Record<string, unknown>): Promise<unknown> {
  const ai = getGemini();
  // The SDK overloads create() for streaming/non-streaming; we always use
  // the non-streaming form and read output_text. NOTE: call it as a method
  // (never detach the function — it needs its `this` receiver internally).
  const interactions = ai.interactions as unknown as {
    create(p: Record<string, unknown>): Promise<{ output_text?: string }>;
  };
  const started = Date.now();
  let interaction;
  try {
    interaction = await interactions.create(params);
  } catch (err) {
    // Strong-model daily quota (free tier: 20 req/day for Helium) —
    // degrade gracefully to the fast model instead of failing the lab.
    const msg = err instanceof Error ? err.message : String(err);
    if (params.model === MODEL && /\b429\b|per day/i.test(msg)) {
      console.log(
        `[gemini] ${MODEL} daily quota hit — falling back to ${FAST_MODEL}`,
      );
      interaction = await interactions.create({
        ...params,
        model: FAST_MODEL,
      });
    } else {
      throw err;
    }
  }
  const elapsed = Date.now() - started;
  const text = interaction.output_text;
  console.log(
    `[gemini] model=${String(params.model ?? "?")} ${elapsed}ms out=${text ? text.length : 0}chars`,
  );
  if (!text)
    throw new Error(
      "Gemini returned no text output (possibly truncated at the token limit).",
    );
  const cleaned = text
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");
  try {
    return JSON.parse(cleaned);
  } catch (err) {
    throw new Error(
      `Gemini output was truncated/invalid JSON (${err instanceof Error ? err.message : err}).`,
    );
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Exponential backoff with jitter for 429/503 — per the Builder Guide. */
async function withRetry<T>(fn: () => Promise<T>, tries = 4): Promise<T> {
  let lastErr: unknown;
  for (let i = 0; i < tries; i++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      // Daily-quota 429s ("20 requests per day... retry in 19h") never
      // succeed on retry within this request — fail fast instead of
      // burning minutes (and logged attempts) on backoff.
      if (/requests per day|per day on free tier|retry in \d+h/i.test(msg)) {
        throw err;
      }
      const retryable =
        /\b(429|503|500)\b/.test(msg) ||
        /resource.?exhausted|overloaded|unavailable|no text output|truncated|invalid JSON/i.test(
          msg,
        );
      if (!retryable || i === tries - 1) throw err;
      await sleep(Math.min(8000, 500 * 2 ** i) + Math.random() * 400);
    }
  }
  throw lastErr;
}

/* ------------------------------------------------------------------ */
/*  Stage 1 — EXTRACT                                                  */
/* ------------------------------------------------------------------ */

const EXTRACT_SYSTEM = `You are PaperLab's extraction engine. You read a research paper (PDF) and extract everything needed to rebuild its core quantitative model as an interactive simulation.

Rules:
- Extract ONLY what is actually in the paper. Every claim and parameter MUST include the exact page number (1-indexed) and a short verbatim quote containing the value.
- "claims" = headline numeric results the paper reports that a FORWARD simulation at the paper's parameters would PREDICT (e.g. R0 = 2.4, peak prevalence, peak timing, equilibrium value, final size, relative comparisons between scenarios). Prefer claims a simple simulation can reproduce exactly. Give each a stable id like "c1", "c2".
- Do NOT list fitted-parameter estimates, confidence/fit bounds, or calibration results (e.g. "best-fit attack rate between 0.16 and 0.20 vs ABM") as claims in a SIMULATION paper — those are inputs/estimation outputs, not predictions. Put fitted values in "parameters" instead. (In an EXPLORER paper, reported empirical numbers — including benchmark scores and bounds — ARE the claims.)
- "parameters" = the model's input parameters with their paper values, symbols and units. Give stable ids like "p_beta".
- PROCESS MODELS COUNT AS SIMULATABLE: a paper describing a stochastic or discrete process (an agent/system loop with rounds or steps, sampling or evaluation procedures, decision/acceptance rules, thresholds) can be rebuilt as a Monte Carlo process simulation: the simulator ticks rounds/steps, samples outcomes from the paper's stated rates or distributions, and applies the paper's stated rules. For such papers: parameters = the process's rates, thresholds, set sizes and rule constants; claims = reported outcome statistics (acceptance rates, rounds-to-outcome, final scores, per-round score tables); modelDescription = the step-by-step process rules. Give stochastic claims a generous tolerancePct (20-40) reflecting sampling noise.
- Choose labKind:
  - "simulation" — the paper has a quantitative model (equations/formulas) OR a quantified stochastic/discrete process (rounds, sampling, acceptance rules). Claims = quantities the model predicts; parameters = model inputs.
  - "explorer" — the paper mainly REPORTS results without a generative model: empirical studies, benchmarks, measurements, theorem bounds/constants, surveys with statistics, system evaluations. Claims = key reported numbers (scores, measured values, bounds, counts); parameters = conditions, sample sizes, settings, constants. modelDescription = what was studied/measured and how, in words.
  - ALWAYS extract numbers when the paper reports any. Set isSimulatable=false ONLY if the paper contains literally no numeric values at all (then claims and parameters will be empty). In doubt, choose "explorer". Do NOT invent a generative model for explorer papers.
- summary: 2-3 sentences, plain English, what the paper does and why it matters.
- modelDescription: the mathematical model in words/equations (ODEs, recurrence, formula) as stated in the paper.
- focusArea: "science" for natural/physical/science research, "work" for future-of-work, "community" for communities/daily-life, else "open".
- Never output clinical/medical advice. This is a reproduction tool, not a medical advisor.`;

export async function extractFromPdf(pdfBase64: string): Promise<Extraction> {
  const raw = await withRetry(() =>
    createJson({
      model: MODEL,
      system_instruction: EXTRACT_SYSTEM,
      input: [
        {
          type: "user_input",
          content: [
            {
              type: "document",
              mime_type: "application/pdf",
              data: pdfBase64,
            },
            {
              type: "text",
              text: "Extract the title, authors, year, abstract, headline numeric claims (with page + verbatim quote), model parameters (with page + quote), and whether this paper's core model can be rebuilt as a small deterministic simulation. Return ONLY the JSON object matching the schema.",
            },
          ],
        },
      ],
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: EXTRACTION_JSON_SCHEMA,
      },
      generation_config: { max_output_tokens: 16384, thinking_level: "medium" },
    }),
  );
  return ExtractionSchema.parse(raw);
}

/* ------------------------------------------------------------------ */
/*  Stage 2 — BUILD                                                    */
/* ------------------------------------------------------------------ */

const SIMULATOR_CONTRACT = `Simulator contract (STRICT — your code is executed in a sandbox with only Math/JSON available):
- Define exactly one top-level function: function simulate(params) { ... }
- params is a plain object keyed by control id. Use ONLY params.<id> for inputs. No imports, no require, no fetch, no DOM, no external libraries, no Date/Math.random (deterministic only).
- Return { x: number[], series: { <seriesId>: number[] }, metrics: { <metricId>: number } }.
- Every series array must have the SAME length as x (the grid). Use at most 2000 grid points and at most ~200k integration steps.
- metrics must compute the headline quantities from the simulation itself (e.g. peak = max of a series), NOT hardcode the paper's numbers.
- ANTI-CIRCULARITY (important): controls must be CAUSAL model parameters (rates, initial conditions, capacities, population sizes) — NEVER a control whose default value equals the quantity a linked claim/metric reports (e.g. do not expose "peak prevalence" as a slider defaulting to the paper's peak, and do not rescale a series so its peak identically equals a control). Every linked metric must be an EMERGENT output of the trajectory (computed from the simulated series/state), so that reproducing the paper's claim is a real check, not an echo. If the paper parameterizes by peak observables, still choose causal controls (e.g. transmission/recovery rates, N, I0) and let peaks emerge.
- Controls: 2-6 numeric sliders. defaultValue = the paper's value. min/max must bracket the paper value generously (paper value strictly inside). step sensible.
- Series: 1-4 plotted curves. Metrics: one per claim you intend to reproduce, each with claimId linking to the extraction claim id. Compute metrics honestly from the run.
- Use the paper's own equations where stated. Prefer simple Euler/RK4 integration with small dt, then sample onto the x grid.
- Code must be robust: never return NaN/Infinity for parameters within [min,max] (clamp internally if needed).
- STOCHASTIC PROCESSES: if the model is a Monte Carlo / round-based process (sampling, acceptance gates, per-round scores), implement a small seeded PRNG inside simulate (e.g. mulberry32 with a fixed seed like 42, optionally offset by a control) — never Math.random. Series = per-round state/history (scores, version, cumulative quantities); metrics = rates/averages/final values over the run (e.g. acceptance rate, rounds to first acceptance, final score).
- DOMAIN GRAPH (when chartKind is "graph"): additionally return graph:{nodes:[{id,label,layer}],edges:[[fromId,toId],...]} and frames:number[][] where frames[i] aligns with x[i] and frames[i][nodeIndex] is that node's activation/state in [0,1] at step i. Use for: neural-network architectures (nodes grouped by layer, edges between consecutive layers; activations from your actual forward pass), cyclic processes (stages in a ring, the active stage lit per round), circuit/workflow/agent graphs. Keep nodes <=64. Activations must be computed by your simulation (e.g. hidden-unit outputs), not faked curves. Series/metrics are still required as usual.
- LARGE NETWORKS (when chartKind is "layers", total units > 128): return layers:[unitsPerLayer,...] and frames:number[][] = activations of ALL units concatenated in layer order at each step, each in [0,1] (map tanh via (v+1)/2), computed for ONE FIXED probe input/sample so the input layer stays meaningful while hidden layers evolve. Use for realistic deep MLPs/CNNs/transformers where a node graph would be unreadable.`;

const BUILD_SYSTEM = `You are PaperLab's lab builder. Given a paper extraction (claims, parameters, model description), you produce (a) a UI manifest and (b) simulator code implementing the paper's model.

${SIMULATOR_CONTRACT}

Manifest rules:
- controls[].id must match parameter ids where possible (sanitize to [a-zA-Z0-9_], start with letter).
- series[].id and metrics[].id likewise.
- chartTitle/xLabel/xUnit describe the main plot. explanation: 3-5 sentences on what the user is looking at and what to try (push sliders past the paper's values).
- chartKind: "line" for ordinary time/parameter series. "graph" when the paper's subject IS a diagram — neural network architecture (layers of units with connections), a cyclic process/agent loop (stages in a ring), circuit or workflow graph — then simulate must also return graph+frames (see contract) computed from the actual simulated forward passes/rounds. "layers" for large networks (>128 units total: per-layer activation grids from a fixed probe input — see contract). "points" only for unordered categorical results from simulation sweeps.
- colors: use distinct hex colors from this palette: #2dd4bf, #f59e0b, #38bdf8, #f472b6, #a78bfa, #34d399.
- Link a metric (with claimId) to EVERY extraction claim wherever the model can produce that quantity, even approximately. Never leave a claim unlinked without saying why in explanation.`;

const BUILD_SYSTEM_EXPLORER = `You build an EXPLORER lab for a paper that reports empirical results without a generative model. The lab visualizes the paper's REPORTED numbers and lets users filter/scale them. Honesty is the whole point: never invent a mechanism the paper does not state.

Simulator contract:
- Define exactly one top-level function: function simulate(params) { ... } — pure, deterministic, no imports/network/DOM/Date/Math.random. Only Math/JSON available.
- Embed the reported data INSIDE your code as a literal array, copying values ONLY from the extraction's claims and parameters (never invent numbers). Keep item labels/order sensible (e.g. as reported in the paper).
- Return { x: number[], series: { <seriesId>: number[] }, metrics: { <metricId>: number } } with all series the same length as x. x is the item index (0..n-1) unless items have a natural numeric axis in the extraction.
- Controls (2-4 sliders) must transform the reported data in transparent ways, e.g.: minimum-value threshold (items below it are scaled/filtered — but at the DEFAULT the series must reproduce reported values exactly), smoothing window (default 0 = no smoothing), scale factor (default 1). Defaults must all be identity/no-op so the baseline run equals the reported data. Clamp transformed values to their physical ranges (percentages to [0,100], counts to >=0, probabilities to [0,1]) for every control setting, not just defaults.
- Metrics: one per extraction claim, returning that claim's embedded reported value at baseline (this verifies faithful transcription — the receipt is a DATA-FIDELITY check, not model reproduction). Compute metrics FROM the same transformed data array used for the series (by item index) — never literal constants — so controls move metrics and series together. Plus optionally summary metrics (mean/max/min/count) computed from the embedded data.
- explanation (REQUIRED, plain honesty): state clearly that this paper reports no generative model, that the lab visualizes its reported results, and that the receipt checks transcription fidelity of the extracted numbers against the paper. Suggested explorations: threshold/smoothing/scale effects.
- chartTitle must name what is plotted (e.g. "Reported benchmark scores by method"); xLabel e.g. "Result (as reported)".
- Colors: use distinct hex colors from this palette: #2dd4bf, #f59e0b, #38bdf8, #f472b6, #a78bfa, #34d399.
- ONE QUANTITY PER SERIES — NEVER MIX UNITS: a series may only contain values of one quantity with one unit (e.g. validation accuracies across attempts). NEVER place percentages, unitless rewards/scores, counts and runtimes in the same series, and never connect unrelated metrics into one curve. Choose ONE coherent quantity family for the charted series (the paper's main reported metric across conditions/attempts/methods); every other quantity appears ONLY as a metric.
- chartKind: choose "line" ONLY when x is a meaningfully ordered numeric axis (time, round, dose, size, temperature...) AND the series shares one unit. Otherwise choose "points" (discrete markers over categories/indexes — no connecting curve; smoothing categorical indexes into a fake continuous curve is a honesty bug).`;

export async function buildLab(
  extraction: Extraction,
): Promise<BuildResult> {
  const raw = await withRetry(() =>
    createJson({
      model: MODEL,
      system_instruction:
        extraction.labKind === "explorer"
          ? BUILD_SYSTEM_EXPLORER
          : BUILD_SYSTEM,
      input: `Paper extraction:\n${JSON.stringify(extraction, null, 2)}\n\nBuild the lab. Return ONLY the JSON object matching the schema.`,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: BUILD_JSON_SCHEMA,
      },
      generation_config: { max_output_tokens: 16384, thinking_level: "medium" },
    }),
  );
  return BuildSchema.parse(raw);
}

/* ------------------------------------------------------------------ */
/*  Stage 3 — REPAIR                                                   */
/* ------------------------------------------------------------------ */

export async function repairLab(args: {
  extraction: Extraction;
  manifest: LabManifest;
  code: string;
  report: VerificationReport;
  error?: string;
}): Promise<BuildResult> {
  const diffs = verificationDiffs(args.report);
  const raw = await withRetry(() =>
    createJson({
      model: MODEL,
      system_instruction:
        args.extraction.labKind === "explorer"
          ? BUILD_SYSTEM_EXPLORER
          : BUILD_SYSTEM,
      input:
        `Paper extraction:\n${JSON.stringify(args.extraction, null, 2)}\n\n` +
        `Previous manifest:\n${JSON.stringify(args.manifest, null, 2)}\n\n` +
        `Previous simulator code:\n${args.code}\n\n` +
        `Verification failed. Baseline (paper) parameters did NOT reproduce the paper's claims:\n${diffs}\n` +
        (args.error ? `Runner error: ${args.error}\n` : "") +
        `\nFix the model/code so baseline parameters reproduce the linked claims honestly ` +
        `(fix equations, units, initial conditions, or integration — never hardcode claim values). ` +
        `You may adjust controls/metrics if needed, but keep ids stable where possible. Return ONLY the JSON object matching the schema.`,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: BUILD_JSON_SCHEMA,
      },
      generation_config: { max_output_tokens: 16384, thinking_level: "medium" },
    }),
  );
  return BuildSchema.parse(raw);
}

/* ------------------------------------------------------------------ */
/*  Ask the lab — counterfactual via function-style overrides          */
/* ------------------------------------------------------------------ */

export async function askLab(args: {
  extractionTitle: string;
  manifest: LabManifest;
  currentParams: Record<string, number>;
  question: string;
}): Promise<AskResult> {
  const controlList = args.manifest.controls
    .map(
      (c) =>
        `- ${c.id} (${c.label}${c.symbol ? " " + c.symbol : ""}, ${c.unit}): range [${c.min}, ${c.max}], paper value ${c.paperValue ?? c.defaultValue}, current ${args.currentParams[c.id] ?? c.defaultValue}`,
    )
    .join("\n");

  const call = (model: string) =>
    withRetry(() =>
      createJson({
        model,
        system_instruction:
          "You answer counterfactual questions about an interactive simulation of a research paper. " +
          "You may ONLY change named controls (by id) to values inside their ranges. " +
          "Pick the minimal overrides that answer the question. Explain in 2-4 plain sentences what you changed and what to look at. " +
          "Never give medical/clinical advice. " +
          "If the question cannot be answered by changing these controls (the mechanism is not modeled in this lab), return overrides as an empty array and explain honestly what the lab can and cannot say. Return ONLY the JSON object matching the schema.",
        input:
          `Paper: ${args.extractionTitle}\nControls:\n${controlList}\n\nQuestion: ${args.question}\n\n` +
          `Return overrides (controlId + new value) that best answer the question, plus a short explanation.`,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: ASK_JSON_SCHEMA,
        },
        generation_config: { max_output_tokens: 2048, thinking_level: "low" },
      }),
    );

  let raw: unknown;
  try {
    raw = await call(FAST_MODEL);
  } catch {
    raw = await call(MODEL);
  }
  return AskResultSchema.parse(raw);
}
