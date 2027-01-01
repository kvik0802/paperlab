"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  BadgeCheck,
  CheckCircle2,
  CircleHelp,
  FlaskConical,
  Loader2,
  MessageSquareText,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  XCircle,
  X,
} from "lucide-react";
import type { LabBundle, Params, SimulateOutput, VerificationRow } from "@/lib/types";
import { useSimulator } from "./SimulatorRunner";
import { LabChart } from "./LabChart";
import { GraphViz } from "./GraphViz";
import { LayersViz } from "./LayersViz";
import { PhasePlot } from "./PhasePlot";
import { SweepExplorer } from "./SweepExplorer";
import { TexText } from "./TexText";
import { GuideBot, type BotMood } from "./GuideBot";
import { cn, formatNumber } from "@/lib/utils";

const FOCUS_LABEL: Record<string, string> = {
  science: "Science & discovery",
  work: "Future of work",
  community: "Communities & daily life",
  open: "Open build",
};

/** Number that tween-animates to its target instead of jumping. */
function AnimatedNumber({ value }: { value: number }) {
  const [display, setDisplay] = useState(value);
  const fromRef = useRef(value);
  useEffect(() => {
    const from = fromRef.current;
    const to = value;
    if (from === to) return;
    const start = performance.now();
    const dur = 350;
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      const cur = from + (to - from) * eased;
      fromRef.current = cur;
      setDisplay(cur);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <>{formatNumber(display, 4)}</>;
}

export function LabViewer({ lab }: { lab: LabBundle }) {
  const { run, frame } = useSimulator();
  const manifest = lab.manifest;

  const paperParams = useMemo<Params>(() => {
    const p: Params = {};
    for (const c of manifest.controls) p[c.id] = c.defaultValue;
    return p;
  }, [manifest]);

  const [params, setParams] = useState<Params>(paperParams);
  const [paperOutput, setPaperOutput] = useState<SimulateOutput | null>(null);
  const [currentOutput, setCurrentOutput] = useState<SimulateOutput | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);

  // Counterfactual ("ask the lab") state
  const [cfParams, setCfParams] = useState<Params | null>(null);
  const [cfOutput, setCfOutput] = useState<SimulateOutput | null>(null);
  const [cfExplanation, setCfExplanation] = useState<string | null>(null);
  const [cfUnanswerable, setCfUnanswerable] = useState(false);
  const [asking, setAsking] = useState(false);
  const [question, setQuestion] = useState("");

  // Visualization mode + animated time playhead
  const [vizTab, setVizTab] = useState<"time" | "phase" | "sweep">("time");
  const [playFrac, setPlayFrac] = useState(1);
  const [playing, setPlaying] = useState(false);

  const seqRef = useRef({ paper: 0, current: 0, cf: 0 });
  const paramsRef = useRef(params);
  useEffect(() => {
    paramsRef.current = params;
  }, [params]);

  const doRun = useCallback(
    async (
      target: "paper" | "current" | "cf",
      p: Params,
      apply: (out: SimulateOutput) => void,
    ) => {
      const seq = ++seqRef.current[target];
      try {
        const out = await run(lab.simulatorCode, p);
        if (seqRef.current[target] === seq) apply(out);
      } catch (err) {
        if (seqRef.current[target] === seq) {
          setError(err instanceof Error ? err.message : String(err));
        }
      }
    },
    [lab.simulatorCode, run],
  );

  // Paper baseline run (once per lab)
  useEffect(() => {
    void doRun("paper", paperParams, (out) => {
      setPaperOutput(out);
      setCurrentOutput((cur) => cur ?? out);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lab.id]);

  // Current-params run (debounced)
  useEffect(() => {
    const t = setTimeout(() => {
      setRunning(true);
      void doRun("current", params, (out) => {
        setCurrentOutput(out);
        setError(null);
      }).finally(() => setRunning(false));
    }, 120);
    return () => clearTimeout(t);
  }, [params, doRun]);

  // Counterfactual run
  useEffect(() => {
    if (!cfParams) return;
    void doRun("cf", cfParams, (out) => {
      setCfOutput(out);
      setError(null);
    });
  }, [cfParams, doRun]);

  const differsFromPaper = useMemo(
    () => manifest.controls.some((c) => params[c.id] !== c.defaultValue),
    [manifest, params],
  );

  const cfActive = cfParams !== null;
  const chartPrimary = cfActive ? cfOutput : currentOutput;
  const chartOverlay = cfActive ? currentOutput : differsFromPaper ? paperOutput : null;

  // Playhead animation (time scrubber)
  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => {
      setPlayFrac((prev) => {
        const next = prev + 0.0125;
        if (next >= 1) {
          setPlaying(false);
          return 1;
        }
        return next;
      });
    }, 50);
    return () => clearInterval(id);
  }, [playing]);

  const playhead = useMemo(() => {
    const xs = chartPrimary?.x;
    const firstSeries = chartPrimary?.series[manifest.series[0]?.id ?? ""];
    const len = xs?.length ?? firstSeries?.length ?? 0;
    if (len < 2) return { x: null as number | null, idx: 0 };
    const idxF = playFrac * (len - 1);
    const i0 = Math.floor(idxF);
    const i1 = Math.min(len - 1, i0 + 1);
    const xVal = xs ? xs[i0] + (xs[i1] - xs[i0]) * (idxF - i0) : idxF;
    return { x: xVal, idx: Math.round(idxF) };
  }, [chartPrimary, manifest, playFrac]);

  const metrics = chartPrimary?.metrics ?? {};
  const verification = lab.verification;
  const rowByClaim = useMemo(() => {
    const m = new Map<string, VerificationRow>();
    verification?.rows.forEach((r) => m.set(r.claimId, r));
    return m;
  }, [verification]);

  // Guide character narration, derived from live lab state.
  const guide = useMemo<{ mood: BotMood; message: string }>(() => {
    if (error) {
      return {
        mood: "warning",
        message: `Hmm, the simulator hit a snag: ${error.slice(0, 140)}`,
      };
    }
    if (asking) {
      return {
        mood: "thinking",
        message: "Thinking… I'll turn your question into new slider values and re-run the model.",
      };
    }
    if (cfUnanswerable) {
      return {
        mood: "warning",
        message:
          "Honest answer: this lab's controls can't answer that — the mechanism isn't in the reported data. I won't fake a number. Ask about the reported results instead.",
      };
    }
    if (cfActive) {
      return {
        mood: "happy",
        message: "Counterfactual computed! Solid = your what-if, dashed = your previous settings. Clear it to go back.",
      };
    }
    if (differsFromPaper) {
      return {
        mood: "idle",
        message:
          "You've left the paper's values behind — dashed line shows the paper's own run for comparison. Hit “Paper values” to reset.",
      };
    }
    if (verification && verification.total > 0) {
      if (verification.passedCount === verification.total) {
        return {
          mood: "happy",
          message:
            lab.extraction.labKind === "explorer"
              ? `Fidelity clean: ${verification.passedCount}/${verification.total} reported values verified against the paper. Drag the sliders to explore the reported results!`
              : `Receipt is clean: ${verification.passedCount}/${verification.total} claims reproduced at the paper's own parameters. Now drag a slider past the paper!`,
        };
      }
      return {
        mood: "warning",
        message: `${verification.passedCount}/${verification.total} claims reproduced. The receipt below flags the rest honestly — unverified is never hidden.`,
      };
    }
    return {
      mood: "idle",
      message: "This lab is running at the paper's own values. Drag a slider and watch the model respond.",
    };
  }, [error, asking, cfUnanswerable, cfActive, differsFromPaper, verification, lab]);

  async function askLab(e: React.FormEvent) {
    e.preventDefault();
    if (!question.trim() || asking) return;
    setAsking(true);
    setError(null);
    setCfUnanswerable(false);
    try {
      const res = await fetch("/api/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: lab.extraction.title,
          manifest,
          currentParams: paramsRef.current,
          question: question.trim(),
        }),
      });
      const body = (await res.json()) as {
        overrides?: Array<{ controlId: string; value: number }>;
        explanation?: string;
        error?: string;
      };
      if (!res.ok) throw new Error(body.error ?? "Ask-the-lab failed");
      const overrides = body.overrides ?? [];
      if (overrides.length === 0) {
        // Gemini judged the question unanswerable from this lab's
        // controls. Surface that honestly — never dress it up as a
        // computed counterfactual.
        setCfUnanswerable(true);
        setCfParams(null);
        setCfExplanation(
          body.explanation ??
            "This question cannot be answered from this lab's controls — the mechanism it needs isn't modeled here.",
        );
        return;
      }
      const next: Params = { ...paramsRef.current };
      for (const o of overrides) {
        const control = manifest.controls.find((c) => c.id === o.controlId);
        if (!control) continue;
        next[o.controlId] = Math.min(control.max, Math.max(control.min, o.value));
      }
      setCfParams(next);
      setCfExplanation(body.explanation ?? "");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setAsking(false);
    }
  }

  function clearCounterfactual() {
    setCfParams(null);
    setCfOutput(null);
    setCfExplanation(null);
    setCfUnanswerable(false);
    setQuestion("");
  }

  return (
    <div className="mx-auto w-full max-w-7xl px-4 pb-20 pt-6 sm:px-6">
      {frame}

      {/* ---------- Header ---------- */}
      <header className="mb-6">
        <div className="mb-3 flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-300/30 bg-teal-300/10 px-2.5 py-1 font-medium text-teal-200">
            <FlaskConical className="h-3.5 w-3.5" />
            {lab.sourceType === "seed"
              ? "Canonical model lab"
              : lab.sourceType === "arxiv"
                ? `Generated from arXiv:${lab.arxivId ?? ""}`
                : "Generated from uploaded paper"}
          </span>
          <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-zinc-300">
            {FOCUS_LABEL[lab.extraction.focusArea] ?? "Open build"}
          </span>
          {lab.extraction.labKind === "explorer" && (
            <span className="rounded-full border border-amber-300/30 bg-amber-300/10 px-2.5 py-1 font-medium text-amber-200">
              Results explorer — no generative model in paper
            </span>
          )}
          {verification && (
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-medium",
                verification.passedCount === verification.total && verification.total > 0
                  ? "border-emerald-300/30 bg-emerald-300/10 text-emerald-200"
                  : "border-amber-300/30 bg-amber-300/10 text-amber-200",
              )}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              {lab.extraction.labKind === "explorer"
                ? `${verification.passedCount}/${verification.total} reported values verified`
                : `Reproduces ${verification.passedCount}/${verification.total} reported claims`}
            </span>
          )}
        </div>
        <h1 className="max-w-4xl font-serif text-3xl leading-tight text-zinc-50 sm:text-4xl">
          {lab.extraction.title}
        </h1>
        <p className="mt-2 text-sm text-zinc-400">
          {lab.extraction.authors.join(", ")}
          {lab.extraction.year ? ` · ${lab.extraction.year}` : ""}
          {lab.arxivId ? (
            <>
              {" · "}
              <a
                className="text-teal-300 underline-offset-2 hover:underline"
                href={`https://arxiv.org/abs/${lab.arxivId}`}
                target="_blank"
                rel="noreferrer"
              >
                arXiv:{lab.arxivId}
              </a>
            </>
          ) : null}
        </p>
        {lab.extraction.summary && (
          <p className="mt-3 max-w-3xl text-sm leading-relaxed text-zinc-300">
            <TexText text={lab.extraction.summary} />
          </p>
        )}
      </header>

      {error && (
        <div className="mb-5 flex items-start gap-2 rounded-xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[340px_1fr]">
        {/* ---------- Controls column ---------- */}
        <aside className="space-y-5">
          <section className="rounded-2xl border border-white/10 bg-[#101614] p-4">
            <GuideBot mood={guide.mood} message={guide.message} compact />
          </section>

          <section className="rounded-2xl border border-white/10 bg-[#101614] p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
                <SlidersHorizontal className="h-4 w-4 text-teal-300" />
                Model controls
              </h2>
              <button
                type="button"
                onClick={() => {
                  setParams(paperParams);
                  clearCounterfactual();
                }}
                className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/5 px-2 py-1 text-xs text-zinc-300 transition hover:bg-white/10"
              >
                <RotateCcw className="h-3 w-3" /> Paper values
              </button>
            </div>
            <div className="space-y-5">
              {manifest.controls.map((c) => {
                const value = params[c.id] ?? c.defaultValue;
                const paperPct =
                  c.paperValue !== undefined
                    ? ((c.paperValue - c.min) / (c.max - c.min)) * 100
                    : null;
                const isPaper = value === c.defaultValue;
                return (
                  <div key={c.id}>
                    <div className="mb-1 flex items-baseline justify-between gap-2">
                      <label htmlFor={`ctl-${c.id}`} className="text-sm text-zinc-200">
                        {c.label}{" "}
                        {c.symbol && <span className="text-zinc-500">{c.symbol}</span>}
                      </label>
                      <span className="font-mono text-sm text-teal-200">
                        {formatNumber(value, 4)}
                        {c.unit ? <span className="ml-1 text-xs text-zinc-500">{c.unit}</span> : null}
                      </span>
                    </div>
                    <div className="relative">
                      <input
                        id={`ctl-${c.id}`}
                        type="range"
                        min={c.min}
                        max={c.max}
                        step={c.step}
                        value={value}
                        onChange={(e) =>
                          setParams((p) => ({ ...p, [c.id]: Number(e.target.value) }))
                        }
                        className="w-full accent-teal-300"
                      />
                      {paperPct !== null && (
                        <div
                          className="pointer-events-none absolute -bottom-1 h-2.5 w-0.5 bg-amber-300"
                          style={{ left: `calc(${Math.min(100, Math.max(0, paperPct))}% - 1px)` }}
                          title={`Paper value: ${c.paperValue}`}
                        />
                      )}
                    </div>
                    <div className="mt-1 flex justify-between text-[11px] text-zinc-500">
                      <span>
                        {formatNumber(c.min, 3)} {c.unit}
                      </span>
                      <span className={isPaper ? "text-amber-200" : ""}>
                        {c.paperValue !== undefined
                          ? `paper: ${formatNumber(c.paperValue, 4)} ${c.unit}`
                          : ""}
                      </span>
                      <span>
                        {formatNumber(c.max, 3)} {c.unit}
                      </span>
                    </div>
                    {c.description && <p className="mt-1 text-xs text-zinc-500">{c.description}</p>}
                  </div>
                );
              })}
            </div>
            <p className="mt-4 border-t border-white/10 pt-3 text-xs leading-relaxed text-zinc-500">
              Amber tick = the paper&apos;s own value. Drag past it to explore
              counterfactuals the authors never ran.
            </p>
          </section>

          {/* Ask the lab */}
          <section className="rounded-2xl border border-white/10 bg-[#101614] p-5">
            <h2 className="mb-1 flex items-center gap-2 text-sm font-semibold text-zinc-100">
              <MessageSquareText className="h-4 w-4 text-teal-300" />
              Ask this lab
            </h2>
            <p className="mb-3 text-xs leading-relaxed text-zinc-500">
              Gemini reads your question, picks new control values, and re-runs
              the simulation — the answer is computed, not hallucinated.
            </p>
            <form onSubmit={askLab} className="space-y-2">
              <textarea
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                rows={2}
                placeholder="e.g. What if we halve transmission but double recovery speed?"
                className="w-full resize-none rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-teal-300/50 focus:outline-none"
              />
              <button
                type="submit"
                disabled={asking || !question.trim()}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-300 px-3 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-teal-200 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {asking ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                {asking ? "Running counterfactual…" : "Run counterfactual"}
              </button>
            </form>
            {(cfActive || cfUnanswerable) && (
              <div
                className={cn(
                  "mt-3 rounded-xl border p-3",
                  cfUnanswerable
                    ? "border-amber-300/30 bg-amber-300/5"
                    : "border-teal-300/25 bg-teal-300/5",
                )}
              >
                <div className="mb-1 flex items-start justify-between gap-2">
                  <p
                    className={cn(
                      "text-xs font-semibold uppercase tracking-wide",
                      cfUnanswerable ? "text-amber-200" : "text-teal-200",
                    )}
                  >
                    {cfUnanswerable ? "Cannot answer from this lab" : "Counterfactual"}
                  </p>
                  <button
                    type="button"
                    onClick={clearCounterfactual}
                    className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-zinc-200"
                  >
                    <X className="h-3 w-3" /> Clear
                  </button>
                </div>
                {cfExplanation && (
                  <p className="text-sm leading-relaxed text-zinc-200">
                    <TexText text={cfExplanation} />
                  </p>
                )}
              </div>
            )}
          </section>
        </aside>

        {/* ---------- Main viz column ---------- */}
        <div className="space-y-5">
          <section className="rounded-2xl border border-white/10 bg-[#101614] p-5">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-zinc-100">{manifest.chartTitle}</h2>
              <span className="inline-flex items-center gap-2 text-xs text-zinc-500">
                {running && <Loader2 className="h-3.5 w-3.5 animate-spin text-teal-300" />}
                {cfActive ? (
                  <span>
                    <span className="text-teal-200">solid = counterfactual</span>
                    {" · dashed = your settings"}
                  </span>
                ) : differsFromPaper ? (
                  <span>
                    <span className="text-zinc-200">solid = your settings</span>
                    {" · "}
                    <span className="text-amber-200">dashed = paper values</span>
                  </span>
                ) : (
                  <span className="text-amber-200">at paper values</span>
                )}
              </span>
            </div>
            {/* Visualization mode tabs */}
            <div className="mb-3 flex flex-wrap gap-1.5" role="tablist" aria-label="Visualization">
              {(
                [
                  { id: "time", label: "▶ Time series" },
                  { id: "phase", label: "◉ Phase plot" },
                  { id: "sweep", label: "▦ Parameter sweep" },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={vizTab === t.id}
                  onClick={() => setVizTab(t.id)}
                  className={cn(
                    "rounded-lg px-3 py-1.5 text-xs font-medium transition",
                    vizTab === t.id
                      ? "bg-teal-300 text-zinc-950"
                      : "bg-white/5 text-zinc-300 hover:bg-white/10",
                  )}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {vizTab === "time" && (
              <>
                {manifest.chartKind === "layers" && chartPrimary?.layers ? (
                  <LayersViz
                    layers={chartPrimary.layers}
                    frames={chartPrimary.frames}
                    playFrac={playFrac}
                  />
                ) : manifest.chartKind === "graph" && chartPrimary?.graph ? (
                  <GraphViz
                    graph={chartPrimary.graph}
                    frames={chartPrimary.frames}
                    playFrac={playFrac}
                  />
                ) : (
                  <LabChart
                    manifest={manifest}
                    primary={chartPrimary}
                    overlay={chartOverlay}
                    overlayLabel={cfActive ? "your settings" : "paper values"}
                    primaryLabel={cfActive ? "counterfactual" : undefined}
                    playheadX={playhead.x}
                  />
                )}
                {chartPrimary && (
                  <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-400">
                    {manifest.series.map((s) => {
                      const v = chartPrimary.series[s.id]?.[playhead.idx];
                      return (
                        <span key={s.id}>
                          <span style={{ color: s.color || undefined }}>{s.label}</span> ={" "}
                          <span className="font-mono text-zinc-200">
                            {typeof v === "number" ? formatNumber(v, 4) : "—"}
                          </span>
                        </span>
                      );
                    })}
                  </div>
                )}
              </>
            )}
            {vizTab === "phase" && (
              <PhasePlot manifest={manifest} output={chartPrimary} playFrac={playFrac} />
            )}
            {vizTab !== "sweep" && (
              <div className="mt-2 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    if (playing) {
                      setPlaying(false);
                    } else {
                      if (playFrac >= 1) setPlayFrac(0);
                      setPlaying(true);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-teal-300 px-3 py-1.5 text-xs font-semibold text-zinc-950 transition hover:bg-teal-200"
                >
                  {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  {playing ? "Pause" : "Animate"}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1000}
                  value={Math.round(playFrac * 1000)}
                  onChange={(e) => {
                    setPlaying(false);
                    setPlayFrac(Number(e.target.value) / 1000);
                  }}
                  className="min-w-0 flex-1 accent-amber-400"
                  aria-label="Time scrubber"
                />
                <span className="font-mono text-xs text-zinc-300">
                  {manifest.xLabel} = {playhead.x !== null ? formatNumber(playhead.x, 3) : "—"}
                  {manifest.xUnit ? ` ${manifest.xUnit}` : ""}
                </span>
              </div>
            )}
            {vizTab === "sweep" && (
              <SweepExplorer
                manifest={manifest}
                claims={lab.extraction.claims}
                simulatorCode={lab.simulatorCode}
                paperParams={paperParams}
                run={run}
              />
            )}
            {vizTab === "time" && manifest.explanation && (
              <p className="mt-3 border-t border-white/10 pt-3 text-sm leading-relaxed text-zinc-400">
                <TexText text={manifest.explanation} />
              </p>
            )}
          </section>

          {/* Metrics */}
          {manifest.metrics.length > 0 && (
            <section>
              <h2 className="mb-3 text-sm font-semibold text-zinc-100">Live metrics</h2>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {manifest.metrics.map((m) => {
                  const v = metrics[m.id];
                  const row = m.claimId ? rowByClaim.get(m.claimId) : undefined;
                  return (
                    <div
                      key={m.id}
                      className="rounded-xl border border-white/10 bg-[#101614] p-3.5"
                    >
                      <p className="text-xs text-zinc-500">{m.label}</p>
                      <p className="mt-1 font-mono text-xl text-zinc-50">
                        {typeof v === "number" ? <AnimatedNumber value={v} /> : "—"}
                        {m.unit ? <span className="ml-1 text-xs text-zinc-500">{m.unit}</span> : null}
                      </p>
                      {row ? (
                        <p
                          className={cn(
                            "mt-1 inline-flex items-center gap-1 text-[11px]",
                            row.pass ? "text-emerald-300" : "text-amber-300",
                          )}
                        >
                          {row.pass ? (
                            <CheckCircle2 className="h-3 w-3" />
                          ) : (
                            <XCircle className="h-3 w-3" />
                          )}
                          paper: {formatNumber(row.paperValue, 4)} {row.unit}
                        </p>
                      ) : (
                        m.description && <p className="mt-1 text-[11px] text-zinc-600">{m.description}</p>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Verification receipt */}
          {verification && verification.rows.length > 0 && (
            <section className="rounded-2xl border border-white/10 bg-[#101614] p-5">
              <div className="mb-1 flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
                  <BadgeCheck className="h-4 w-4 text-teal-300" />
                  Reproduction receipt
                </h2>
                <span className="text-xs text-zinc-500">
                  {verification.passedCount}/{verification.total} claims ·{" "}
                  {verification.attempts} attempt{verification.attempts === 1 ? "" : "s"}
                </span>
              </div>
              <p className="mb-4 text-xs leading-relaxed text-zinc-500">
                {lab.extraction.labKind === "explorer"
                  ? "This paper reports results rather than a generative model, so this receipt checks data fidelity: the values embedded in the lab above, transcribed exactly from the extraction, checked against the numbers the paper itself reports. Unverified claims are flagged — never hidden."
                  : "The simulator above, run at the paper's own parameter values, checked against the numbers the paper itself reports. Unverified claims are flagged — never hidden."}
              </p>
              <ul className="divide-y divide-white/5">
                {verification.rows.map((r) => {
                  const unverified = !r.metricId;
                  return (
                    <li key={r.claimId} className="py-3">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        {unverified ? (
                          <CircleHelp className="h-4 w-4 shrink-0 text-zinc-500" />
                        ) : r.pass ? (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" />
                        ) : (
                          <XCircle className="h-4 w-4 shrink-0 text-rose-300" />
                        )}
                        <span className="text-sm text-zinc-100">{r.label}</span>
                        <span className="font-mono text-xs text-zinc-400">
                          paper <span className="text-zinc-100">{formatNumber(r.paperValue, 4)}{r.unit ? ` ${r.unit}` : ""}</span>
                          {" → sim "}
                          <span className="text-zinc-100">
                            {r.simValue === null ? "—" : `${formatNumber(r.simValue, 4)}${r.unit ? ` ${r.unit}` : ""}`}
                          </span>
                          {r.errorPct !== null && (
                            <span className="text-zinc-500"> ({r.errorPct.toFixed(1)}% err)</span>
                          )}
                        </span>
                        <span className="ml-auto rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[11px] text-zinc-400">
                          p. {r.page}
                        </span>
                        {unverified && (
                          <span className="text-[11px] text-zinc-500">unverified</span>
                        )}
                      </div>
                      {r.quote && (
                        <p className="mt-1 pl-7 text-xs italic leading-relaxed text-zinc-500">
                          “{r.quote}”
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {/* Paper details */}
          <div className="grid gap-5 md:grid-cols-2">
            <details className="rounded-2xl border border-white/10 bg-[#101614] p-5" open>
              <summary className="cursor-pointer text-sm font-semibold text-zinc-100">
                Parameters extracted from the paper ({lab.extraction.parameters.length})
              </summary>
              <ul className="mt-3 space-y-2.5">
                {lab.extraction.parameters.map((p) => (
                  <li key={p.id} className="text-xs leading-relaxed">
                    <span className="text-zinc-200">
                      {p.label} {p.symbol && <span className="text-zinc-500">({p.symbol})</span>} ={" "}
                      <span className="font-mono text-teal-200">
                        {formatNumber(p.value, 5)} {p.unit}
                      </span>{" "}
                      <span className="rounded bg-white/5 px-1 py-0.5 text-[10px] text-zinc-400">
                        p.{p.page}
                      </span>
                    </span>
                    <span className="block text-zinc-500">{p.description}</span>
                  </li>
                ))}
                {lab.extraction.parameters.length === 0 && (
                  <li className="text-xs text-zinc-500">No parameters extracted.</li>
                )}
              </ul>
            </details>

            <details className="rounded-2xl border border-white/10 bg-[#101614] p-5">
              <summary className="cursor-pointer text-sm font-semibold text-zinc-100">
                Model as stated in the paper
              </summary>
              {lab.extraction.modelDescription ? (
                <p className="mt-3 whitespace-pre-wrap font-mono text-xs leading-relaxed text-zinc-300">
                  <TexText text={lab.extraction.modelDescription} />
                </p>
              ) : (
                <p className="mt-3 text-xs text-zinc-500">No model description extracted.</p>
              )}
              <details className="mt-4">
                <summary className="cursor-pointer text-xs text-zinc-400">
                  Simulator code (auditable — runs in a sandbox with only Math/JSON)
                </summary>
                <pre className="mt-2 max-h-72 overflow-auto rounded-xl bg-black/50 p-3 font-mono text-[11px] leading-relaxed text-zinc-300">
                  {lab.simulatorCode}
                </pre>
              </details>
            </details>
          </div>
        </div>
      </div>
    </div>
  );
}
