"use client";

import { useMemo, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceDot,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { LabManifest, SimulateOutput } from "@/lib/types";
import { formatNumber } from "@/lib/utils";


const PALETTE = ["#2dd4bf", "#f59e0b", "#38bdf8", "#f472b6", "#a78bfa", "#34d399"];

/**
 * Phase / state-space plot: one series against another (the trajectory
 * the system traces through its state space). For predator–prey this
 * draws the famous orbiting spirals; for SIR it draws S→I→R arcs.
 */
export function PhasePlot({
  manifest,
  output,
  playFrac = 1,
}: {
  manifest: LabManifest;
  output: SimulateOutput | null;
  /** 0..1 time-playhead fraction; dot + trail follow it. */
  playFrac?: number;
}) {
  const available = useMemo(
    () =>
      manifest.series.filter(
        (s) => output && Array.isArray(output.series[s.id]) && output.series[s.id].length > 1,
      ),
    [manifest, output],
  );

  const [xId, setXId] = useState<string | null>(null);
  const [yId, setYId] = useState<string | null>(null);

  const xSeries = available.find((s) => s.id === xId) ?? available[0];
  const ySeries =
    available.find((s) => s.id === yId && s.id !== xSeries?.id) ??
    available.find((s) => s.id !== xSeries?.id) ??
    available[0];

  const data = useMemo(() => {
    if (!output || !xSeries || !ySeries) return [];
    const xs = output.series[xSeries.id];
    const ys = output.series[ySeries.id];
    const n = Math.min(xs.length, ys.length);
    const head = Math.max(0, Math.min(n - 1, Math.round(playFrac * (n - 1))));
    return Array.from({ length: n }, (_, i) => ({
      x: xs[i],
      y: ys[i],
      yTrail: i <= head ? ys[i] : null,
    }));
  }, [output, xSeries, ySeries, playFrac]);

  const selectClass =
    "rounded-lg border border-white/10 bg-black/40 px-2 py-1.5 text-xs text-zinc-200 focus:border-teal-300/50 focus:outline-none";

  if (!output || available.length < 2 || !xSeries || !ySeries) {
    return (
      <div className="flex h-[360px] items-center justify-center rounded-xl border border-white/10 bg-black/30 px-6 text-center text-sm text-zinc-500">
        Phase plots need at least two series. This lab has{" "}
        {available.length} — try the time-series or sweep views instead.
      </div>
    );
  }

  const yIdx = manifest.series.findIndex((s) => s.id === ySeries.id);
  const stroke = ySeries.color || PALETTE[yIdx % PALETTE.length];

  const headIdx =
    data.length > 0
      ? Math.max(0, Math.min(data.length - 1, Math.round(playFrac * (data.length - 1))))
      : 0;
  const head = data[headIdx];

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2 text-xs text-zinc-400">
        <span>X axis</span>
        <select
          className={selectClass}
          value={xSeries.id}
          onChange={(e) => setXId(e.target.value)}
          aria-label="Phase plot X series"
        >
          {available.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
        <span>Y axis</span>
        <select
          className={selectClass}
          value={ySeries.id}
          onChange={(e) => setYId(e.target.value)}
          aria-label="Phase plot Y series"
        >
          {available.map((s) => (
            <option key={s.id} value={s.id} disabled={s.id === xSeries.id}>
              {s.label}
            </option>
          ))}
        </select>
        <span className="text-zinc-600">· the curve is the trajectory over time</span>
      </div>
      <div className="h-[340px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 12, right: 16, bottom: 8, left: 8 }}>
            <CartesianGrid stroke="rgba(255,255,255,0.08)" strokeDasharray="3 3" />
            <XAxis
              dataKey="x"
              type="number"
              domain={["dataMin", "dataMax"]}
              tickCount={5}
              tickFormatter={(v: number) => formatNumber(v, 3)}
              tick={{ fill: "#a1a1aa", fontSize: 12 }}
              tickLine={false}
              axisLine={{ stroke: "rgba(255,255,255,0.15)" }}
              label={{
                value: xSeries.label + (xSeries.unit ? ` (${xSeries.unit})` : ""),
                position: "insideBottom",
                offset: -4,
                fill: "#a1a1aa",
                fontSize: 12,
              }}
            />
            <YAxis
              dataKey="y"
              type="number"
              domain={["dataMin", "dataMax"]}
              tickCount={5}
              tickFormatter={(v: number) => formatNumber(v, 3)}
              tick={{ fill: "#a1a1aa", fontSize: 12 }}
              tickLine={false}
              axisLine={false}
              width={56}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: "#111715",
                border: "1px solid rgba(255,255,255,0.12)",
                borderRadius: 10,
                color: "#f4f4f5",
                fontSize: 12,
              }}
              formatter={(value) => {
                const n = typeof value === "number" ? value : Number(value);
                return Number.isFinite(n)
                  ? n.toLocaleString(undefined, { maximumFractionDigits: 3 })
                  : "—";
              }}
            />
            <Line
              type="monotone"
              dataKey="y"
              name={`${ySeries.label} vs ${xSeries.label}`}
              stroke={stroke}
              strokeWidth={1.5}
              strokeOpacity={0.35}
              dot={false}
              isAnimationActive={false}
            />
            <Line
              type="monotone"
              dataKey="yTrail"
              name="elapsed"
              stroke={stroke}
              strokeWidth={3}
              dot={false}
              connectNulls={false}
              isAnimationActive={false}
              legendType="none"
            />
            {head && (
              <ReferenceDot
                x={head.x}
                y={head.y}
                r={6}
                fill="#f59e0b"
                stroke="#090d0c"
                strokeWidth={2}
              />
            )}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-2 text-xs text-zinc-500">
        Each point is one moment in time; the path is the system&apos;s
        trajectory through state space. Closed loops = sustained
        oscillation. A curve that crosses itself never happens in a true
        2-D autonomous system — watch for it as a diagnostic.
      </p>
    </div>
  );
}
