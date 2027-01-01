"use client";

import { useMemo } from "react";
import type { SimulateGraph } from "@/lib/types";

/**
 * Domain-native diagram renderer: neural-network architectures
 * (layered layout, activations glow per forward pass) and cyclic
 * processes (ring layout, active stage lit). Frame index follows the
 * shared time playhead, so Animate/scrub drives the diagram live.
 */
export function GraphViz({
  graph,
  frames,
  playFrac = 1,
}: {
  graph: SimulateGraph;
  frames?: number[][] | undefined;
  playFrac?: number;
}) {
  const { positions, layerGroups } = useMemo(() => {
    const W = 800;
    const H = 360;
    const nodes = graph.nodes;
    const withLayer = nodes.filter((n) => typeof n.layer === "number").length;
    const distinctLayers = new Set(
      nodes.map((n) => (typeof n.layer === "number" ? n.layer : -1)),
    ).size;
    // Recurrent/single-layer nets (all nodes in one column) render far
    // better on a ring with chords than as a vertical stack whose
    // fully-connected edges all overlap on one line.
    const layered =
      withLayer >= Math.ceil(nodes.length * 0.8) && distinctLayers >= 2;

    const pos = new Map<string, { x: number; y: number }>();
    let groups: Array<{ layer: number; ids: string[] }> = [];

    if (layered) {
      const byLayer = new Map<number, string[]>();
      for (const n of nodes) {
        const layer = typeof n.layer === "number" ? n.layer : 0;
        if (!byLayer.has(layer)) byLayer.set(layer, []);
        byLayer.get(layer)!.push(n.id);
      }
      const layers = [...byLayer.keys()].sort((a, b) => a - b);
      groups = layers.map((layer) => ({ layer, ids: byLayer.get(layer)! }));
      const nCols = layers.length;
      groups.forEach((g, ci) => {
        const x = nCols === 1 ? W / 2 : 70 + (ci * (W - 140)) / (nCols - 1);
        const count = g.ids.length;
        const spacing = count > 1 ? Math.min(62, 300 / (count - 1)) : 0;
        const startY = H / 2 - (spacing * (count - 1)) / 2;
        g.ids.forEach((id, ri) => {
          pos.set(id, { x, y: count === 1 ? H / 2 : startY + ri * spacing });
        });
      });
    } else {
      const n = nodes.length;
      nodes.forEach((node, i) => {
        const angle = (2 * Math.PI * i) / Math.max(1, n) - Math.PI / 2;
        pos.set(node.id, {
          x: W / 2 + 320 * Math.cos(angle),
          y: H / 2 + 128 * Math.sin(angle),
        });
      });
    }
    return { positions: pos, layerGroups: groups };
  }, [graph]);

  const frameIdx =
    frames && frames.length > 0
      ? Math.max(0, Math.min(frames.length - 1, Math.round(playFrac * (frames.length - 1))))
      : -1;
  const activations = frameIdx >= 0 ? frames![frameIdx] : undefined;

  const nodeIndex = useMemo(() => {
    const m = new Map<string, number>();
    graph.nodes.forEach((n, i) => m.set(n.id, i));
    return m;
  }, [graph]);

  const r =
    graph.nodes.length <= 12 ? 12 : graph.nodes.length <= 30 ? 9 : 6;

  return (
    <svg
      viewBox="0 0 800 360"
      className="h-[360px] w-full"
      role="img"
      aria-label="Diagram visualization"
      preserveAspectRatio="xMidYMid meet"
    >
      {/* edges */}
      {graph.edges.map(([a, b], i) => {
        const pa = positions.get(a);
        const pb = positions.get(b);
        if (!pa || !pb) return null;
        const ai = nodeIndex.get(a) ?? -1;
        const bi = nodeIndex.get(b) ?? -1;
        const active =
          activations !== undefined &&
          ((activations[ai] ?? 0) > 0.6 || (activations[bi] ?? 0) > 0.6);
        return (
          <line
            key={i}
            x1={pa.x}
            y1={pa.y}
            x2={pb.x}
            y2={pb.y}
            stroke={active ? "#f59e0b" : "rgba(255,255,255,0.16)"}
            strokeWidth={active ? 1.6 : 1}
            strokeOpacity={active ? 0.75 : 1}
          />
        );
      })}
      {/* layer captions */}
      {layerGroups.map((g) => {
        const first = positions.get(g.ids[0]);
        if (!first) return null;
        return (
          <text
            key={g.layer}
            x={first.x}
            y={22}
            textAnchor="middle"
            fontSize="11"
            fill="#71717a"
          >
            layer {g.layer}
          </text>
        );
      })}
      {/* nodes */}
      {graph.nodes.map((n, i) => {
        const p = positions.get(n.id);
        if (!p) return null;
        const raw = activations?.[i];
        const v =
          typeof raw === "number" && Number.isFinite(raw)
            ? Math.max(0, Math.min(1, raw))
            : 0;
        const fill =
          activations === undefined
            ? "rgba(45,212,191,0.35)"
            : `rgba(45,212,191,${(0.15 + 0.85 * v).toFixed(2)})`;
        return (
          <g key={n.id}>
            <circle
              cx={p.x}
              cy={p.y}
              r={r}
              fill={fill}
              stroke={v > 0.75 ? "#f59e0b" : "#115e59"}
              strokeWidth={v > 0.75 ? 2 : 1.2}
            />
            {n.label && graph.nodes.length <= 36 && (
              <text
                x={p.x}
                y={p.y + r + 13}
                textAnchor="middle"
                fontSize="10"
                fill="#a1a1aa"
              >
                {n.label}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
