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

  // Optional graph/frames (domain-native diagrams): sanitize + cap.
  let graph: SimulateOutput["graph"];
  const graphRaw = obj.graph as
    | { nodes?: unknown; edges?: unknown }
    | undefined;
  if (graphRaw && Array.isArray(graphRaw.nodes) && Array.isArray(graphRaw.edges)) {
    const nodes = graphRaw.nodes
      .filter(
        (n): n is Record<string, unknown> =>
          !!n && typeof n === "object" && typeof (n as { id?: unknown }).id === "string",
      )
      .slice(0, 128)
      .map((n) => ({
        id: String(n.id),
        label: typeof n.label === "string" ? n.label : undefined,
        layer:
          typeof n.layer === "number" && Number.isFinite(n.layer)
            ? Math.round(n.layer)
            : undefined,
      }));
    const validIds = new Set(nodes.map((n) => n.id));
    const edges = graphRaw.edges
      .filter(
        (e): e is [string, string] =>
          Array.isArray(e) &&
          validIds.has(String(e[0])) &&
          validIds.has(String(e[1])),
      )
      .slice(0, 2000)
      .map((e) => [String(e[0]), String(e[1])] as [string, string]);
    if (nodes.length > 0) graph = { nodes, edges };
  }

  let layers: number[] | undefined;
  if (Array.isArray(obj.layers)) {
    const parsed = obj.layers.filter(
      (v): v is number =>
        typeof v === "number" && Number.isFinite(v) && v >= 1 && v <= 4096,
    );
    const sum = parsed.reduce((a, b) => a + b, 0);
    if (parsed.length >= 2 && parsed.length <= 32 && sum <= 8192) {
      layers = parsed.map((v) => Math.round(v));
    }
  }

  let frames: number[][] | undefined;
  if ((graph || layers) && Array.isArray(obj.frames)) {
    const frameWidth = graph
      ? graph.nodes.length
      : layers!.reduce((a, b) => a + b, 0);
    frames = obj.frames
      .filter((f): f is unknown[] => Array.isArray(f))
      .slice(0, 512)
      .map((f) =>
        f
          .slice(0, frameWidth)
          .map((v) => (typeof v === "number" && Number.isFinite(v) ? v : 0)),
      );
    if (frames.length === 0) frames = undefined;
  }

  return { x, series, metrics, graph, frames, layers };
}
