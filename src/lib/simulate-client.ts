import type { SimulateOutput } from "./types";

/** Client-safe output normalization (mirrors the server runner). */
export function normalizeOutput(raw: unknown): SimulateOutput {
  if (!raw || typeof raw !== "object") {
    throw new Error("Simulator did not return an object.");
  }
  const obj = raw as Record<string, unknown>;
  const seriesRaw = (obj.series ?? {}) as Record<string, unknown>;
  const metricsRaw = (obj.metrics ?? {}) as Record<string, unknown>;
  const xRaw = obj.x;

  const series: Record<string, number[]> = {};
  for (const [k, v] of Object.entries(seriesRaw)) {
    if (Array.isArray(v)) {
      series[k] = v.map((n) => (typeof n === "number" ? n : Number(n)));
    }
  }
  const metrics: Record<string, number> = {};
  for (const [k, v] of Object.entries(metricsRaw)) {
    metrics[k] = typeof v === "number" ? v : Number(v);
  }
  const x = Array.isArray(xRaw)
    ? xRaw.map((n) => (typeof n === "number" ? n : Number(n)))
    : undefined;

  if (Object.keys(series).length === 0) {
    throw new Error("Simulator returned no series.");
  }
  return { x, series, metrics };
}
