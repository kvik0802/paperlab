"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Loader2, Play } from "lucide-react";
import type { Claim, LabManifest, Params, SimulateOutput } from "@/lib/types";
import { formatNumber } from "@/lib/utils";

const SWEEP_POINTS = 25;

type RunFn = (code: string, params: Params) => Promise<SimulateOutput>;

interface SweepPoint {
  v: number;
  m: number | null;
}

/**
 * Parameter sweep explorer: holds all controls at paper values, sweeps
 * ONE control across its full range, and plots a chosen metric. This
 * reveals the outcome landscape — thresholds and cliffs (e.g. R₀ = 1)
 * that a single time-series curve cannot show.
 */
export function SweepExplorer({
  manifest,
  claims,
  simulatorCode,
  paperParams,
  run,
}: {
  manifest: LabManifest;
  claims: Claim[];
  simulatorCode: string;
  paperParams: Params;
  run: RunFn;
}) {
  const controls = manifest.controls;
  const metrics = manifest.metrics;

  const firstMetricWithClaim =
    metrics.find((m) => m.claimId) ?? metrics[0];

  const [controlId, setControlId] = useState(controls[0]?.id ?? "");
  const [metricId, setMetricId] = useState(firstMetricWithClaim?.id ?? "");
  const [points, setPoints] = useState<SweepPoint[]>([]);
  const [status, setStatus] = useState<"idle" | "running" | "done" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const runSeq = useRef(0);

  const control = controls.find((c) => c.id === controlId) ?? controls[0];
  const metric = metrics.find((m) => m.id === metricId) ?? metrics[0];
  const claim = useMemo(() => {
    if (!metric?.claimId) return undefined;
    return claims.find((c) => c.id === metric.claimId);
  }, [metric, claims]);

  const runSweep = useCallback(async () => {
    if (!control || !metric) return;
    const seq = ++runSeq.current;
    setStatus("running");
    setError(null);
    const collected: SweepPoint[] = [];
    try {
      for (let i = 0; i < SWEEP_POINTS; i++) {
        if (runSeq.current !== seq) return; // superseded
        const v = control.min + ((control.max - control.min) * i) / (SWEEP_POINTS - 1);
        const out = await run(simulatorCode, { ...paperParams, [control.id]: v });
        const m = out.metrics[metric.id];
        collected.push({ v, m: typeof m === "number" && Number.isFinite(m) ? m : null });
        if (runSeq.current === seq) setPoints([...collected]);
      }
      if (runSeq.current === seq) setStatus("done");
    } catch (err) {
      if (runSeq.current === seq) {
        setStatus("error");
        setError(err instanceof Error ? err.message : String(err));
      }
    }
  }, [control, metric, paperParams, run, simulatorCode]);

  // Auto-run when axes change (deferred to next frame; runSeq supersession
  // cancels stale sweeps if the user switches axes mid-run).
  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      void runSweep();
    });
    return () => cancelAnimationFrame(raf);
  }, [runSweep]);

  const selectClass =
    "rounded-lg border border-white/10 bg-black/40 px-2 py-1.5 text-xs text-zinc-200 focus:border-teal-300/50 focus:outline-none";

  const finite = points.map((p) => p.m).filter((m): m is number => m !== null);
  const mMin = finite.length ? Math.min(...finite) : 0;
  const mMax = finite.length ? Math.max(...finite) : 1;

  if (!control || !metric || metrics.length === 0) {
    return (
      <div className="flex h-[300px] items-center justify-center rounded-xl border border-white/10 bg-black/30 px-6 text-center text-sm text-zinc-500">
        This lab exposes no metrics to sweep.
      </div>
    );
  }

  const paperValue = control.paperValue ?? control.defaultValue;

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2 text-xs text-zinc-400">
        <span>Sweep</span>
        <select
          className={selectClass}
          value={control.id}
          onChange={(e) => setControlId(e.target.value)}
          aria-label="Sweep control"
        >
          {controls.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
        <span>→ outcome</span>
        <select
          className={selectClass}
          value={metric.id}
          onChange={(e) => setMetricId(e.target.value)}
          aria-label="Sweep metric"
        >
          {metrics.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => void runSweep()}
          disabled={status === "running"}
          className="inline-flex items-center gap-1.5 rounded-lg bg-teal-300 px-2.5 py-1.5 font-semibold text-zinc-950 transition hover:bg-teal-200 disabled:opacity-50"
        >
          {status === "running" ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Play className="h-3.5 w-3.5" />
          )}
          {status === "running" ? "Sweeping…" : "Re-run"}
        </button>
        <span className="text-zinc-600">other controls held at paper values</span>
      </div>

      {error && (
        <p className="mb-3 rounded-lg border border-red-400/30 bg-red-400/10 px-3 py-2 text-xs text-red-200">
          Sweep stopped: {error}
        </p>
      )}

      <div className="h-[320px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={points} margin={{ top: 12, right: 16, bottom: 8, left: 8 }}>
            <CartesianGrid stroke="rgba(255,255,255,0.08)" strokeDasharray="3 3" />
            <XAxis
              dataKey="v"
              type="number"
              domain={["dataMin", "dataMax"]}
              tick={{ fill: "#a1a1aa", fontSize: 12 }}
              tickLine={false}
              axisLine={{ stroke: "rgba(255,255,255,0.15)" }}
              label={{
                value: control.label + (control.unit ? ` (${control.unit})` : ""),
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
              tickFormatter={(v: number) => formatNumber(v, 3)}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: "#111715",
                border: "1px solid rgba(255,255,255,0.12)",
                borderRadius: 10,
                color: "#f4f4f5",
                fontSize: 12,
              }}
              formatter={(value, name) => [
                value === null || value === undefined
                  ? "—"
                  : formatNumber(Number(value), 4),
                String(name),
              ]}
            />
            <ReferenceLine
              x={paperValue}
              stroke="#f59e0b"
              strokeWidth={2}
              strokeDasharray="5 4"
              label={{
                value: `paper: ${formatNumber(paperValue, 4)}`,
                position: "insideTopRight",
                fill: "#fbbf24",
                fontSize: 11,
              }}
            />
            {claim && (
              <ReferenceLine
                y={claim.value}
                stroke="#f59e0b"
                strokeWidth={1.5}
                strokeDasharray="3 4"
                label={{
                  value: `paper claim: ${formatNumber(claim.value, 4)}${claim.unit ? " " + claim.unit : ""}`,
                  position: "insideTopLeft",
                  fill: "#fbbf24",
                  fontSize: 11,
                }}
              />
            )}
            <Line
              type="monotone"
              dataKey="m"
              name={`${metric.label}${metric.unit ? ` (${metric.unit})` : ""}`}
              stroke="#2dd4bf"
              strokeWidth={2.5}
              dot={{ r: 2.5, fill: "#2dd4bf" }}
              connectNulls={false}
              isAnimationActive
              animationDuration={700}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>

      {/* Heat strip: metric magnitude across the sweep */}
      <div className="mt-3">
        <div className="flex h-3 overflow-hidden rounded-md border border-white/10">
          {points.map((p, i) => {
            const norm =
              p.m === null || mMax === mMin ? 0 : (p.m - mMin) / (mMax - mMin);
            return (
              <div
                key={i}
                className="flex-1 transition-all duration-500"
                style={{
                  backgroundColor:
                    p.m === null
                      ? "rgba(255,255,255,0.05)"
                      : `rgba(45,212,191,${(0.12 + 0.88 * norm).toFixed(2)})`,
                }}
                title={`${control.label} = ${formatNumber(p.v, 4)} → ${metric.label} = ${p.m === null ? "—" : formatNumber(p.m, 4)}`}
              />
            );
          })}
          {points.length === 0 &&
            Array.from({ length: SWEEP_POINTS }).map((_, i) => (
              <div key={i} className="flex-1 bg-white/5" />
            ))}
        </div>
        <p className="mt-1.5 text-[11px] text-zinc-500">
          Heat strip: {metric.label} magnitude across the sweep (bright = large). Amber
          vertical = paper value
          {claim ? " · amber horizontal = paper's reported claim" : ""}. Where the curve
          crosses the claim line, the model agrees with the paper — and you can see exactly
          where it stops agreeing.
        </p>
      </div>
    </div>
  );
}
