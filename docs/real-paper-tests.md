# Real-paper pipeline tests (Day 1)

Synthetic-paper baseline: 5/5 claims, first attempt, 71–109s
(`A Simple SIR Model for Campus Influenza`, generated PDF).

## arXiv:2010.07000 — Analytical Parameter Estimation of the SIR Epidemic Model (COVID-19)

PDF 476KB. Attempt 1 (high thinking, 8192 tok build budget):

- Fetch: <1s
- Extract: 61s — **12 claims, 9 parameters** extracted with citations
- Build: **failed** — `Gemini returned no text output` after ~40s
  (hypothesis: high thinking consumed the 8192 output budget)

Fixes applied before attempt 2:

- Build/repair: `max_output_tokens 8192 → 16384`, `thinking high → medium`
- Extract: `8192 → 16384` (long papers with many claims)
- `withRetry` now also retries empty-output responses (×4, backoff+jitter)

Attempt 2 (16384 tok, medium thinking): **10/10 claims reproduced after
1 repair — total 605s** (extract 391s — vs 61s in attempt 1, huge
free-tier latency variance; build 95s; repair 120s). Lab:
`arxiv-2010-07000`, persisted to `.paperlab-labs/`.

**Circularity finding (important):** several metrics echo controls —
e.g. control `i_m` ("Belgium fatality peak", default 313.97) is the
paper's peak parameter and the series is rescaled so its peak equals
it, making the peak-value claim tautological. R0 metrics are genuinely
derived from RK4 trajectories. Fix applied: anti-circularity rules in
the build prompt (causal controls only; metrics must be emergent).
Re-test after applying to confirm peaks emerge from β/γ/N/I₀-style
controls on the next paper.

## arXiv:2301.04355 — SIR-Model for Households (740KB)

- Extract 129s: 4 claims, 10 parameters.
- Build/verify ×3 attempts, total 381s → **best 2/4**.
- PASS: Bangladesh-vs-Germany relative prevalence (+50% paper vs
  +45.5% sim) and peak-timing lead (60 vs 62 days).
- FAIL (×2): "best-fit in-household attack rate bounds (Poland vs
  ABM)" — calibration outputs vs an agent-based model, not forward
  predictions; no metric could link (sim = null, flagged unverified).

Fixes applied after this test:

- Extraction prompt: claims must be forward-predicted quantities;
  fitted bounds/estimates go to `parameters`, not `claims`.
- Build prompt: link a metric to every claim where possible.
- Verification: 5% tolerance floor (transparent on receipt rows).

## arXiv:0905.3728 — Extinction in Lotka-Volterra model (607KB)

- Extract 59s: 12 claims, 4 parameters.
- Build attempt 1 → verify fail → repair attempt 2 → verify fail →
  repair attempt 3 crashed: `Unterminated string in JSON at
  position 11264` (truncated Gemini output). Whole run errored.
- **Fixes:** truncated/invalid JSON is now retryable; a crashed
  attempt keeps the best lab instead of failing the run.

Re-run same paper via Flash-Lite fallback (Helium quota exhausted):
extract 51s (3 claims, 2 params — Flash is more conservative than
Helium's 12 claims), build 48s, **3/3 reproduced first attempt,
100s total**. Controls causal (system size, asymmetry, prey growth);
metric errors 0% / 2.4% / 4.6% — emergent, not echoes. Lab:
`arxiv-0905-3728` (prey/predator series → phase-plot spirals).

## Upload: Towards Bounded RSI in LLMs (user's PDF, 12pp, 542KB)

Empirical harness/pilot paper — no closed-form model. Previously
extraction declined it ("empirical harness rather than a closed-form
quantitative model"). After teaching extractor+builder about
**Monte Carlo process simulations** (seeded PRNG in `simulate`,
per-round series, rate metrics, 20–40% tolerances for stochastic
claims), Flash-Lite fallback run: extract 44s (3 claims, 4 params),
build first attempt, **3/3 reproduced** (accepted-round validation
68.75→69.89, holdout 43.75→42.98, final test 62.5→64.81), 86s total.
Lab: `upload-4c4d49be` — sliders: rounds / LoRA rank / learning rate;
series: validation, holdout, test accuracy per round; acceptance
gate with revert-on-reject. Caveat: Flash extraction is conservative
(3 claims vs Helium's typical 10–12) — regenerate on Helium after
quota reset for the richer claim set (1/4 acceptance, per-round
table, model-solved counts, loss trajectory).

## Domain graph mode — synthetic NN paper + seed MLP

User request: papers should visualize *their subject* (e.g. a neural
network's live wiring), not only generic curves. Added `chartKind:
"graph"`: simulator may additionally return `graph{nodes,edges}` +
`frames[][]` activations aligned with x; renderer lays out layers
(or a ring for process loops) and lights nodes by activation at the
shared playhead.

- Hand-built seed `seed-xor-mlp`: real 2→4→1 tanh MLP trained by
  full-batch GD in-browser; final accuracy 100%, loss 0.0052;
  weak settings (lr 0.05, H=2) correctly stall at 75%.
- Synthetic NN paper (auto-builder, Flash-Lite): builder chose
  `chartKind:"graph"` itself, implemented training code with
  graph+frames; **3/4 claims** (stalled-loss 0.223 vs paper 0.26
  failed honestly at 14% err). Lab `upload-1cb2d0ec`, bundled.

## Universal extraction (explorer labs) — arXiv:1708.05296 A Survey of Parallel A*

Pure survey (718KB), previously would have been declined. Now:
extract → `labKind: "explorer"`, build explorer lab embedding the
reported value (sequential A* avg runtime 52.3s, p.14), identity-at-
default controls (scale/threshold), explanation states plainly that
the paper has no generative model and the receipt checks
transcription fidelity. **1/1, 104s** (Flash fallback; Helium would
extract more of the survey's tables). Only papers with literally
zero numeric content now get no lab.

## Explorer chart defects found + fixed (AIRA supplementary index)

User-generated lab from `00_AIRA_Supplementary_Index.pdf` (via UI)
exposed two honesty bugs: (1) one smoothed curve joining
heterogeneous quantities (validation % → holdout % → test % → mean
reward 1.36) crashing to 0 — categorical indexes must not be
connected; (2) ask-the-lab returned zero overrides ("cannot achieve
this") but the UI celebrated it as a computed counterfactual.
Fixes: manifest `chartKind` (`line` only for ordered numeric axes
with a single unit family; `points` = discrete markers otherwise),
explorer prompt now enforces one-quantity-per-series, and
zero-override answers render an amber "Cannot answer from this lab"
panel + warning guide-bot state. Regenerated lab `upload-496487e8`:
points mode, accuracies-only series, 4/4 fidelity, 93s.

## ⚠️ Free-tier daily quota (critical constraint)

Helium free tier: **20 requests/day** (error: "limit: 20 requests per
day on Free Tier. Please retry in 19h…", resets midnight Pacific).
One paper generation ≈ 2–4 strong-model calls (extract + build +
repairs), and retries/empty outputs also consume quota — so budget
≈5–7 paper generations/day on Helium, and testing burns it fast.

Mitigations implemented:

- Daily-quota 429s fail fast (no pointless backoff retries).
- On daily-quota error, extract/build/repair automatically fall back
  to `gemini-3.5-flash-lite` (ask-the-lab model, ~4–6s/call).
- Verified fallback end-to-end same day quota hit: synthetic SIR
  paper → Flash-Lite extract (4 claims; Helium found 5) + build →
  **4/4 reproduced, 86s total**.
- Finished labs are cached on disk (`arxiv-<id>`), so judges/users
  never re-spend quota on a paper that's already been generated.
- UI shows a friendly quota message instead of a raw 429.

## Queue

- arXiv:2301.04355 — SIR-Model for Households (740KB)
- arXiv:0905.3728 — Extinction in Lotka-Volterra model (607KB)
- arXiv:1807.05301 — Robust parameter determination in epidemic models (2.5MB, harder)
