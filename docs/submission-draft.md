# Submission draft — fill in by Fri Jan 8 (Day 7), submit early

Deadline: **Mon Jan 11, 2027, 1:29 PM IST** (Jan 10, 11:59 PM PT).
Submit target: **Fri Jan 8 evening IST** (buffer for fixes).

## Fields

- **Project title:** PaperLab
- **One-line pitch (≤150 chars):**
  `PaperLab: any research paper becomes a hands-on, runnable lab — auto-verified against the paper's own numbers.`
  _(count: 116 chars ✓)_

- **Focus area:** Science and discovery

- **Project description** (problem / who it helps / how it works):
  > Checking a paper's model today means reimplementing it by hand —
  > days of specialist work, usually skipped. Summarizers and chatbots
  > let you *read about* a paper but never touch its model.
  >
  > PaperLab (researchers, students, journalists, policymakers) turns
  > any PDF/arXiv paper into a working lab in about a minute: Gemini
  > extracts the paper's claims, parameters and model (every number
  > cited to its page with a verbatim quote), writes a small
  > deterministic simulator, then **verifies it** — run at the paper's
  > own parameters, the simulation must reproduce the paper's reported
  > numbers within tolerance, with up to 3 self-repair attempts. The
  > result is a reproduction receipt: green checks or honest crosses,
  > unverifiable claims flagged, never hidden. Users then push sliders
  > beyond the paper or ask counterfactual questions that Gemini
  > translates into control changes the simulator actually computes.

- **Live app URL:** _TODO after deploy_
- **GitHub repo:** _TODO after `gh repo create` (public)_
- **Demo video:** _TODO — 60–120s, see docs/demo-script.md_

- **How you used the Gemini API (150–300 words):** _TODO draft below_

  > PaperLab calls the Gemini API at runtime on every generated lab
  > via the Interactions API (`@google/genai`), always server-side.
  > Stage 1 sends the paper PDF as document input
  > (`application/pdf`) with a JSON-schema response format; Gemini
  > returns claims, parameters and the model description, each with
  > page number and verbatim quote, Zod-validated before use. Stage 2
  > prompts for a simulator under a strict contract — one pure
  > `simulate(params)` function plus a UI manifest whose metrics link
  > back to extracted claims. Stage 3 runs the code in a sandbox
  > (`node:vm` server-side, sandboxed iframe in-browser; only
  > `Math`/`JSON` exposed), diffs computed metrics against the paper's
  > claims, and feeds mismatches back to Gemini for up to three
  > repair attempts — hardcoding claim values is explicitly forbidden
  > in the prompt. "Ask this lab" makes one further schema-bound call
  > that selects counterfactual control overrides; the already
  > verified simulator computes the answer locally. The three gallery
  > labs are hand-built canonical models (clearly labelled), included
  > so the app is fully explorable with zero API calls. No other AI
  > providers, no starter templates; libraries (Next.js, Recharts,
  > KaTeX, Zod) are listed in the README. _(≈205 words — recount at submit)_

- **Team:** Solo — _your name/handle_
- **Eligibility checkbox:** confirm majority age, territory, original
  work built Jan 1–10 2027, Official Rules + waiver accepted.

## Pre-submit checklist (from the Submission Guide — do not skip)

1. Incognito-test: live app URL, repo (public), demo video — zero
   paywalls/logins; include test credentials if any (none needed).
2. Demo video 60–120s, English/subtitled, app visible in first 20s.
3. App calls Gemini API at runtime on a current model via the official
   SDK — confirm in hosted env (`/api/health` shows key + model).
4. No hardcoded API keys in repo or client bundle (key is server env only).
5. Keep app + video online through Jan 18.
6. Submit on Fri Jan 8, not the final hour. Drafts editable until deadline.
7. Write-up discloses starters/libraries/APIs (done above).
8. Team list accurate; eligibility confirmed.

## Optional build-in-public post (never judged)

Plain-English disclosure near the top: "My entry for Build the future
with the Gemini API" · no hashtags · link the working app.
Tag @GoogleDeepMind and @cerebral_valley on X.
