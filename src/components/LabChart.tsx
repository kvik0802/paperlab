"use client";

import { useMemo } from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { LabManifest, SimulateOutput } from "@/lib/types";
import { formatNumber } from "@/lib/utils";

const PALETTE = ["#2dd4bf", "#f59e0b", "#38bdf8", "#f472b6", "#a78bfa", "#34d399"];

interface LabChartProps {
  manifest: LabManifest;
  /** Solid lines — the current slider settings (or the counterfactual when active). */
  primary: SimulateOutput | null;
  /** Dashed overlay — paper baseline or pre-question settings. */
  overlay?: SimulateOutput | null;
  overlayLabel?: string;
  primaryLabel?: string;
  /** X value of the animated playhead (time scrubber), if active. */
  playheadX?: number | null;
}

export function LabChart({
  manifest,
  primary,
  overlay,
  overlayLabel = "Paper values",
  primaryLabel,
  playheadX,
}: LabChartProps) {
  const { data, seriesDefs } = useMemo(() => {
    if (!primary) return { data: [] as never[], seriesDefs: manifest.series };
    const xs =
      primary.x ??
      Array.from({ length: primary.series[manifest.series[0]?.id ?? ""]?.length ?? 0 }, (_, i) => i);
    const rows = xs.map((x, i) => {
      const row: Record<string, number | string> = { x };
      for (const s of manifest.series) {
        const vals = primary.series[s.id];
        if (vals && i < vals.length) row[s.id] = vals[i];
        if (overlay) {
          const ovals = overlay.series[s.id];
          if (ovals && i < ovals.length) row[`${s.id}__overlay`] = ovals[i];
        }
      }
      return row;
    });
    return { data: rows, seriesDefs: manifest.series };
  }, [manifest, primary, overlay]);

  const pointsMode = manifest.chartKind === "points";

  if (!primary) {
    return (
      <div className="flex h-[360px] items-center justify-center rounded-xl border border-white/10 bg-black/30 text-sm text-zinc-500">
        Running simulation…
      </div>
    );
  }

  return (
    <div className="h-[360px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 12, right: 16, bottom: 8, left: 8 }}>
          <CartesianGrid stroke="rgba(255,255,255,0.08)" strokeDasharray="3 3" />
          <XAxis
            dataKey="x"
            type="number"
            domain={["dataMin", "dataMax"]}
            tickFormatter={(v: number) => formatNumber(v, 3)}
            tick={{ fill: "#a1a1aa", fontSize: 12 }}
            tickLine={false}
            axisLine={{ stroke: "rgba(255,255,255,0.15)" }}
            label={{
              value: manifest.xUnit ? `${manifest.xLabel} (${manifest.xUnit})` : manifest.xLabel,
              position: "insideBottom",
              offset: -4,
              fill: "#a1a1aa",
              fontSize: 12,
            }}
          />
          <YAxis
            tick={{ fill: "#a1a1aa", fontSize: 12 }}
            tickLine={false}
            axisLine={false}
            width={64}
            tickFormatter={(v: number) =>
              Math.abs(v) >= 10000 ? `${(v / 1000).toFixed(0)}k` : String(v)
            }
          />
          <Tooltip
            contentStyle={{
              backgroundColor: "#111715",
              border: "1px solid rgba(255,255,255,0.12)",
              borderRadius: 10,
              color: "#f4f4f5",
              fontSize: 12,
            }}
            formatter={(value, name) => {
              const label = String(name);
              const n = typeof value === "number" ? value : Number(value);
              return [Number.isFinite(n) ? n.toLocaleString(undefined, { maximumFractionDigits: 3 }) : "—", label];
            }}
          />
          <Legend wrapperStyle={{ fontSize: 12, color: "#d4d4d8" }} />
          {playheadX !== null && playheadX !== undefined && (
            <ReferenceLine
              x={playheadX}
              stroke="#f59e0b"
              strokeWidth={2}
              strokeDasharray="4 3"
            />
          )}
          {overlay &&
            seriesDefs.map((s, i) => (
              <Line
                key={`${s.id}__overlay`}
                type={pointsMode ? "linear" : "monotone"}
                dataKey={`${s.id}__overlay`}
                name={`${s.label} — ${overlayLabel}`}
                stroke={pointsMode ? "transparent" : s.color || PALETTE[i % PALETTE.length]}
                strokeWidth={pointsMode ? 0 : 1.5}
                strokeDasharray="6 4"
                strokeOpacity={0.55}
                dot={
                  pointsMode
                    ? { r: 5, fill: s.color || PALETTE[i % PALETTE.length], fillOpacity: 0.55, stroke: "#090d0c", strokeWidth: 1 }
                    : false
                }
                isAnimationActive animationDuration={400}
              />
            ))}
          {seriesDefs.map((s, i) => (
            <Line
              key={s.id}
              type={pointsMode ? "linear" : "monotone"}
              dataKey={s.id}
              name={primaryLabel ? `${s.label} — ${primaryLabel}` : s.label}
              stroke={pointsMode ? "transparent" : s.color || PALETTE[i % PALETTE.length]}
              strokeWidth={pointsMode ? 0 : 2.5}
              dot={
                pointsMode
                  ? { r: 5.5, fill: s.color || PALETTE[i % PALETTE.length], stroke: "#090d0c", strokeWidth: 1 }
                  : false
              }
              isAnimationActive animationDuration={400}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
