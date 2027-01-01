# PaperLab — every paper becomes a lab you can touch

> **One-line pitch:** PaperLab turns any research paper into a runnable,
> self-verifying interactive lab — and proves it by reproducing the
> paper's own reported numbers.
>
> Focus area: **Science & discovery** · Solo build · Built entirely
> during the hackathon window (Jan 1–10, 2027) with the **Gemini API
> called at runtime** on every generated lab.

## The demo (90 seconds)

1. **0–10s** — "This is how we read science" (a dense PDF) vs PaperLab
   (the same class of model as a living lab with sliders).
2. **10–30s** — Paste an arXiv link → the pipeline traces live:
   *Fetch → Extract (claims + parameters, each with page & quote) →
   Build → Verify*.
3. **30–50s** — The lab opens. The **Reproduction receipt** checks the
   simulator, run at the paper's own values, against the paper's
   reported numbers — green ✓ with page citations. If attempt 1 misses,
   you watch the self-repair loop fix it.
4. **50–70s** — Drag sliders *past* the paper. Ask the lab:
   *"What if we halve transmission and double recovery?"* — Gemini
   picks the new control values, the simulator computes the answer.
5. **70–85s** — Open a gallery lab from a different field (epidemic
   curves → predator–prey cycles): it's general, not a one-off.
6. **85–90s** — "Every paper should be a lab you can touch."

## What PaperLab does

Tools like NotebookLM let you **chat about** a paper. Interactive
papers exist only when authors hand-build them. PaperLab is the first
general engine where an arbitrary paper becomes **working software** —
sliders, live charts, counterfactual exploration — **automatically
verified against the paper's own figures, with a self-repair loop
until it reproduces them.**

The output isn't a summary. It's a *reproduction receipt*:
"4/4 reported claims reproduced within tolerance ✓ p.7".

## How it works

```
PDF / arXiv link
   │  Gemini Interactions API — document input (application/pdf)
   ▼
1 EXTRACT   claims[{value, unit, page, quote}] · parameters · model
   ▼         JSON-schema structured output, Zod-validated
2 BUILD     Gemini writes simulate(params) + UI manifest
   ▼         (controls / series / metrics, metrics linked to claims)
3 VERIFY    sandboxed run at paper values → diff vs claims (±tolerance)
   ▼         mismatch → diff fed back to Gemini → repair (≤3 attempts)
4 EXPLORE   sliders beyond the paper · "Ask this lab" counterfactuals
            (Gemini chooses control overrides; the simulator computes)
```

**Simulator contract** — generated code defines exactly one pure
function, `simulate(params) → {x, series, metrics}`. It executes in a
sandbox with only `Math`/`JSON` available:

- **Browser:** sandboxed `<iframe sandbox="allow-scripts">` (opaque
  origin — no DOM, no network, no storage access to the host page).
- **Server (verification):** `node:vm` context with code generation
  disabled and a timeout.

**Honesty by design**

- Every extracted number carries its page number and a verbatim quote.
- Claims that can't be linked to a simulated metric are shown as
  **unverified** — never hidden, never silently dropped.
- Verification compares *computed* metrics (peaks, thresholds,
  equilibria) — the prompt forbids hardcoding the paper's values.
- If a paper has no simulatable quantitative model, PaperLab says so
  instead of inventing one.

## Gallery labs (canonical references)

Three hand-built labs ship with the app so judges can explore instantly
(generated labs are cached by arXiv id server-side and appear in the
gallery too):

| Lab | Model | Verified claims |
|---|---|---|
| Kermack–McKendrick SIR (1927) | Epidemic compartments | R₀ = 2.4 · herd threshold 58.3% · peak week 14 |
| Pearl–Reed logistic growth (1920) | S-curve saturation | half-capacity time ≈13.1 yrs · K = 10,000 |
| Lotka–Volterra predator–prey (1925) | Coupled oscillations | equilibrium prey γ/δ = 20 · predators α/β = 22.5 |

Receipts for these are computed live by the same verification engine
as generated labs — run `npm run verify:seeds` to check.

## Stack

- **Next.js 16** (App Router) + TypeScript + Tailwind CSS 4
- **Gemini API** via `@google/genai` Interactions API — document input
  for PDFs, `response_format` JSON-schema structured output for
  extraction/build/repair/ask stages
- **Zod** validation of every model response (failures surface as
  errors, never silent fallbacks)
- **Recharts** for lab charts · **KaTeX** for inline math · **Lucide** icons
- Deploy: any Node host (Vercel or Google Cloud Run via AI Studio
  Starter Tier). API key stays server-side; generated labs are cached
  in-memory by arXiv id for the process lifetime (hackathon scope).

Free-tier friendly: one model + schema-constrained calls, per-IP rate
limiting on generation, exponential backoff with jitter on 429/503,
cache-first gallery (zero API calls to browse).

## Run it

```bash
npm install
cp .env.example .env.local   # then paste your key from https://aistudio.google.com/apikey
npm run dev                  # http://localhost:3000
```

Verify your key setup: open `http://localhost:3000/api/health`.

```bash
npm run verify:seeds   # check the gallery labs reproduce their claims
npm run build          # production build
```

## Project layout

```
src/
  lib/
    types.ts           schemas (Zod + Gemini JSON schemas), lab bundle types
    gemini.ts          Interactions API: extract / build / repair / ask
    simulate-server.ts node:vm sandbox runner + verification receipts
    simulate-client.ts output normalization (shared)
    seeds.ts           canonical gallery labs (hand-built simulators)
    store.ts           lab store — seeds + generated labs persisted to
                       disk (.paperlab-labs/, gitignored) so API routes
                       and pages share them across bundles/restarts
    arxiv.ts           arXiv id parsing + PDF fetch
  components/
    PaperForm.tsx      arXiv/PDF input + live SSE pipeline stepper
    LabViewer.tsx      sliders, metrics, receipt, ask-the-lab
    LabChart.tsx       Recharts visualization (paper-baseline overlay)
    SimulatorRunner.tsx sandboxed-iframe simulator execution
    TexText.tsx        inline $math$ rendering via KaTeX
  app/
    page.tsx           landing + gallery
    lab/[id]/page.tsx  lab viewer route
    api/generate       SSE generation pipeline
    api/ask            counterfactual control selection
    api/labs           gallery summaries
    api/health         key/model status
scripts/verify-seeds.ts  seed reproduction check (tsx)
```

## Disclosures & limitations

- **Built entirely during the hackathon window.** Standard libraries
  only beyond the Gemini API and Google tooling (Next.js, Recharts,
  KaTeX, Zod, Lucide) — no starter templates, no third-party AI APIs.
- The three gallery labs are hand-built canonical models, clearly
  labelled "Canonical model lab" in the UI; all other labs are
  Gemini-generated at runtime from the submitted paper.
- **Every paper with reported numbers becomes a lab.** Papers with a
  quantitative model or a quantified process (agent loops, sampling +
  acceptance rules) become **simulation labs** — Monte Carlo process
  simulations included, with seeded PRNGs and sampling-noise
  tolerances. Papers that only *report* results (empirical studies,
  benchmarks, surveys) become **Results Explorer labs**, clearly
  labelled in the UI: they embed the paper's reported values and let
  users filter/scale them, and their receipt checks transcription
  fidelity rather than model reproduction. Only a paper with
  literally no numeric content gets an explanation instead of a lab.
  Partial reproductions are shown honestly on the receipt either way.
- Free-tier Gemini responses may be used by Google to improve its
  products; PaperLab sends only the paper PDF the user provided.
- Generated simulator code is untrusted by design and only ever runs
  inside the sandboxes described above.

## Why it matters

Reproducing a paper's model is how science actually gets checked —
and today it takes days of specialist work, when it happens at all.
PaperLab collapses "paper → working model" to about a minute, with a
receipt. The 2027 version of a PDF is a lab.
