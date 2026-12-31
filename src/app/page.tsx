import Link from "next/link";
import {
  BadgeCheck,
  BookOpen,
  FileText,
  FlaskConical,
  MessageSquareText,
  ShieldCheck,
  Wrench,
} from "lucide-react";
import { listLabs } from "@/lib/store";
import { baselineParams, runSimulatorServer } from "@/lib/simulate-server";
import type { LabBundle } from "@/lib/types";
import { PaperForm } from "@/components/PaperForm";

const FOCUS_LABEL: Record<string, string> = {
  science: "Science & discovery",
  work: "Future of work",
  community: "Communities & daily life",
  open: "Open build",
};

const PALETTE = ["#2dd4bf", "#f59e0b", "#38bdf8", "#f472b6"];

function Sparkline({ lab }: { lab: LabBundle }) {
  let lines: Array<{ color: string; points: string }> = [];
  try {
    const out = runSimulatorServer(lab.simulatorCode, baselineParams(lab.manifest), 2000);
    lines = lab.manifest.series.slice(0, 3).map((s, si) => {
      const vals = out.series[s.id] ?? [];
      if (vals.length < 2) return { color: s.color || PALETTE[si % PALETTE.length], points: "" };
      const step = Math.max(1, Math.floor(vals.length / 72));
      const sampled = vals.filter((_, i) => i % step === 0);
      const min = Math.min(...sampled);
      const max = Math.max(...sampled);
      const span = max - min || 1;
      const points = sampled
        .map((v, i) => {
          const x = (i / (sampled.length - 1)) * 100;
          const y = 30 - ((v - min) / span) * 26;
          return `${x.toFixed(1)},${y.toFixed(1)}`;
        })
        .join(" ");
      return { color: s.color || PALETTE[si % PALETTE.length], points };
    });
  } catch {
    lines = [];
  }
  return (
    <svg
      viewBox="0 0 100 32"
      preserveAspectRatio="none"
      className="h-full w-full"
      aria-hidden="true"
    >
      {lines
        .filter((l) => l.points)
        .map((l, i) => (
          <polyline
            key={i}
            points={l.points}
            fill="none"
            stroke={l.color}
            strokeWidth={1.6}
            vectorEffect="non-scaling-stroke"
          />
        ))}
    </svg>
  );
}

export default function Home() {
  const labs = listLabs();

  return (
    <main>
      {/* ---------- Hero ---------- */}
      <section className="mx-auto flex w-full max-w-7xl flex-col items-center px-4 pb-14 pt-16 text-center sm:px-6 sm:pt-24">
        <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-teal-300/25 bg-teal-300/10 px-3 py-1 text-xs font-medium text-teal-200">
          <FlaskConical className="h-3.5 w-3.5" />
          For the Gemini API New Year Hackathon · Science &amp; discovery
        </p>
        <h1 className="max-w-3xl font-serif text-4xl leading-[1.1] text-zinc-50 sm:text-6xl">
          Every paper should be a{" "}
          <span className="italic text-teal-300">lab you can touch</span>.
        </h1>
        <p className="mt-5 max-w-2xl text-base leading-relaxed text-zinc-400 sm:text-lg">
          Paste an arXiv link. PaperLab reads the paper with Gemini, rebuilds
          its model as a living simulation, then <em className="text-zinc-200">proves</em> it
          by reproducing the paper&apos;s own reported numbers — with page
          citations. Then push the sliders past anything the authors tried.
        </p>
        <div className="mt-8 flex w-full justify-center">
          <PaperForm />
        </div>
        <p className="mt-6 text-xs text-zinc-600">
          ~60 seconds per paper · sandboxed generated code · unverifiable claims flagged, never hidden
        </p>
      </section>

      {/* ---------- How it works ---------- */}
      <section id="how" className="border-t border-white/10 bg-[#0c110f]">
        <div className="mx-auto w-full max-w-7xl px-4 py-14 sm:px-6">
          <h2 className="mb-8 text-center font-serif text-2xl text-zinc-50 sm:text-3xl">
            Read → Build → Verify
          </h2>
          <div className="grid gap-4 md:grid-cols-3">
            {[
              {
                icon: BookOpen,
                title: "1 · Read",
                text: "Gemini ingests the full PDF and extracts headline claims, parameters and the model — every number carries the exact page and a verbatim quote, so nothing is taken on faith.",
              },
              {
                icon: FlaskConical,
                title: "2 · Build",
                text: "Gemini writes a small deterministic simulator plus a UI manifest (sliders, series, metrics). The code runs in a locked sandbox with only Math/JSON — no network, no DOM, no secrets.",
              },
              {
                icon: ShieldCheck,
                title: "3 · Verify & repair",
                text: "The lab runs at the paper's own values and is diffed against the paper's claims. Mismatches feed back for up to 3 self-repair attempts. The result is a reproduction receipt — green checks or honest red crosses.",
              },
            ].map((step) => (
              <div
                key={step.title}
                className="rounded-2xl border border-white/10 bg-[#101614] p-6"
              >
                <step.icon className="mb-3 h-6 w-6 text-teal-300" />
                <h3 className="mb-2 font-semibold text-zinc-50">{step.title}</h3>
                <p className="text-sm leading-relaxed text-zinc-400">{step.text}</p>
              </div>
            ))}
          </div>

          <div className="mt-8 grid gap-3 text-sm text-zinc-400 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { icon: ShieldCheck, text: "Sandboxed execution — generated code can never touch the page or your keys" },
              { icon: FileText, text: "Every claim cited to its page, quote included" },
              { icon: Wrench, text: "Auto-repair loop against the paper's own numbers" },
              { icon: MessageSquareText, text: "\"Ask this lab\" — Gemini sets the controls, the simulator computes the answer" },
            ].map((f) => (
              <div
                key={f.text}
                className="flex items-start gap-2.5 rounded-xl border border-white/10 bg-white/[0.03] p-3.5"
              >
                <f.icon className="mt-0.5 h-4 w-4 shrink-0 text-teal-300" />
                <span className="leading-relaxed">{f.text}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ---------- Gallery ---------- */}
      <section id="gallery" className="border-t border-white/10">
        <div className="mx-auto w-full max-w-7xl px-4 py-14 sm:px-6">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="font-serif text-2xl text-zinc-50 sm:text-3xl">Canonical labs</h2>
              <p className="mt-1 text-sm text-zinc-500">
                Hand-built reference models. Open one, drag the sliders, then read its reproduction receipt.
              </p>
            </div>
            <p className="text-xs text-zinc-600">
              Generated labs appear here too once you build one above.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {labs.map((lab) => (
              <Link
                key={lab.id}
                href={`/lab/${lab.id}`}
                className="group rounded-2xl border border-white/10 bg-[#101614] p-4 transition hover:border-teal-300/40"
              >
                <div className="mb-3 h-20 rounded-xl border border-white/5 bg-black/40 p-2">
                  <Sparkline lab={lab} />
                </div>
                <h3 className="line-clamp-2 font-serif text-lg leading-snug text-zinc-50 group-hover:text-teal-100">
                  {lab.extraction.title}
                </h3>
                <p className="mt-1 line-clamp-1 text-xs text-zinc-500">
                  {lab.extraction.authors.join(", ")}
                  {lab.extraction.year ? ` · ${lab.extraction.year}` : ""}
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300/25 bg-emerald-300/10 px-2 py-0.5 text-emerald-200">
                    <BadgeCheck className="h-3 w-3" />
                    {lab.verification?.passedCount ?? 0}/{lab.verification?.total ?? 0} claims reproduced
                  </span>
                  <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-zinc-400">
                    {FOCUS_LABEL[lab.extraction.focusArea] ?? "Open build"}
                  </span>
                  <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-zinc-400">
                    {lab.manifest.controls.length} controls
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}
