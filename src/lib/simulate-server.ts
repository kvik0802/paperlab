import vm from "node:vm";
import type {
  LabManifest,
  Params,
  SimulateOutput,
  VerificationReport,
  VerificationRow,
} from "./types";
import { pctError } from "./utils";
import { normalizeOutput } from "./simulate-client";

export { normalizeOutput };

/**
 * Runs generated simulator code in a locked-down VM context.
 * The generated code only ever sees Math/JSON — no require, no network,
 * no process. ~2s timeout guards against infinite loops.
 */
export function runSimulatorServer(
  code: string,
  params: Params,
  timeoutMs = 2000,
): SimulateOutput {
  const sandbox: Record<string, unknown> = {
    Math,
    JSON,
    Number,
    Array,
    Object,
    console: { log: () => {}, error: () => {}, warn: () => {} },
  };
  sandbox.globalThis = sandbox;

  const context = vm.createContext(sandbox, {
    name: "paperlab-simulator",
    codeGeneration: { strings: false, wasm: false },
  });

  const wrapped = `"use strict";\n${code}\n;simulate(${JSON.stringify(params)});`;
  const result = vm.runInContext(wrapped, context, { timeout: timeoutMs });

  return normalizeOutput(result);
}



export function baselineParams(manifest: LabManifest): Params {
  const params: Params = {};
  for (const c of manifest.controls) params[c.id] = c.defaultValue;
  return params;
}

/**
 * Compares simulator metrics at paper (baseline) parameters against the
 * numeric claims extracted from the paper. Produces the reproduction
 * receipt shown in the UI.
 */
export function verifyLab(
  code: string,
  manifest: LabManifest,
  claims: Array<{
    id: string;
    label: string;
    value: number;
    unit?: string;
    page: number;
    quote?: string;
    tolerancePct?: number;
  }>,
  attempts: number,
): VerificationReport {
  const params = baselineParams(manifest);
  let output: SimulateOutput | null = null;
  let runError = "";
  try {
    output = runSimulatorServer(code, params);
  } catch (err) {
    runError = err instanceof Error ? err.message : String(err);
  }

  const claimById = new Map(claims.map((c) => [c.id, c]));
  const rows: VerificationRow[] = [];

  for (const metric of manifest.metrics) {
    if (!metric.claimId) continue;
    const claim = claimById.get(metric.claimId);
    if (!claim) continue;
    // 5% floor: papers round reported values and integrators differ;
    // the effective tolerance is shown transparently on every receipt row.
    const tol = Math.max(claim.tolerancePct ?? 5, 5);
    const simValue =
      output && typeof output.metrics[metric.id] === "number"
        ? output.metrics[metric.id]
        : null;
    const err = simValue === null ? null : pctError(simValue, claim.value);
    rows.push({
      claimId: claim.id,
      label: claim.label,
      paperValue: claim.value,
      simValue,
      unit: claim.unit ?? metric.unit ?? "",
      tolerancePct: tol,
      errorPct: err,
      pass: err !== null && err <= tol,
      page: claim.page,
      quote: claim.quote ?? "",
      metricId: metric.id,
    });
  }

  // Claims without a linked metric are reported as unverified, never hidden.
  const linked = new Set(rows.map((r) => r.claimId));
  for (const claim of claims) {
    if (linked.has(claim.id)) continue;
    rows.push({
      claimId: claim.id,
      label: claim.label,
      paperValue: claim.value,
      simValue: null,
      unit: claim.unit ?? "",
      tolerancePct: Math.max(claim.tolerancePct ?? 5, 5),
      errorPct: null,
      pass: false,
      page: claim.page,
      quote: claim.quote ?? "",
      metricId: "",
    });
  }

  if (runError) {
    rows.forEach((r) => {
      r.pass = false;
    });
  }

  return {
    rows,
    passedCount: rows.filter((r) => r.pass).length,
    total: rows.length,
    attempts,
    // Deterministic: new Date() is rejected during static prerender
    // (Cache Components). The store overrides this with lab.createdAt
    // for seeds; the UI does not display generatedAt.
    generatedAt: new Date(0).toISOString(),
  };
}

export function verificationDiffs(report: VerificationReport): string {
  const failed = report.rows.filter((r) => !r.pass);
  if (failed.length === 0) return "All linked metrics reproduced within tolerance.";
  return failed
    .map(
      (r) =>
        `- ${r.label} (metric "${r.metricId || "none"}"): paper=${r.paperValue} ${r.unit}, ` +
        `simulator=${r.simValue === null ? "MISSING/ERROR" : r.simValue} ${r.unit}, ` +
        `error=${r.errorPct === null ? "n/a" : r.errorPct.toFixed(2) + "%"} (tolerance ${r.tolerancePct}%)`,
    )
    .join("\n");
}
