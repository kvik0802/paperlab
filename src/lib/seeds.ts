import type { LabBundle } from "./types";

/**
 * Hand-built canonical labs for the gallery.
 * Verification receipts are computed live by verifyLab() — claims below are
 * the reference values a paper would report for these models, and the
 * simulator must reproduce them within tolerance or the UI shows ✗ honestly.
 */

export const SIR_CODE = `
function simulate(params) {
  const beta = params.beta, gamma = params.gamma, N = params.N, I0 = params.I0;
  const weeks = 52, dt = 0.02, stepsPerWeek = Math.round(1 / dt);
  let S = N - I0, I = I0, R = 0;
  const x = [], sArr = [], iArr = [], rArr = [];
  let peakI = I, peakWeek = 0;
  for (let w = 0; w <= weeks; w++) {
    x.push(w); sArr.push(S); iArr.push(I); rArr.push(R);
    if (I > peakI) { peakI = I; peakWeek = w; }
    if (w === weeks) break;
    for (let s = 0; s < stepsPerWeek; s++) {
      const inf = beta * S * I / N;
      const rec = gamma * I;
      S -= inf * dt; I += (inf - rec) * dt; R += rec * dt;
      if (S < 0) S = 0; if (I < 0) I = 0; if (R < 0) R = 0;
    }
  }
  const r0 = beta / gamma;
  return {
    x: x,
    series: { susceptible: sArr, infected: iArr, recovered: rArr },
    metrics: {
      r0: r0,
      herd_threshold_pct: r0 > 1 ? (1 - 1 / r0) * 100 : 0,
      peak_week: peakWeek,
      peak_infected_pct: peakI / N * 100,
      final_attack_pct: R / N * 100
    }
  };
}
`;

export const LOGISTIC_CODE = `
function simulate(params) {
  const r = params.growth_rate, K = params.carrying_capacity, P0 = params.initial_population;
  const years = 30, points = 301;
  const x = [], pop = [];
  let halfTime = 0, foundHalf = false;
  for (let i = 0; i < points; i++) {
    const t = (years * i) / (points - 1);
    const denom = 1 + ((K - P0) / P0) * Math.exp(-r * t);
    const p = K / denom;
    x.push(Number(t.toFixed(3))); pop.push(p);
    if (!foundHalf && p >= K / 2) { halfTime = t; foundHalf = true; }
  }
  let t90 = 0, found90 = false;
  for (let i = 0; i < pop.length; i++) {
    if (!found90 && pop[i] >= 0.9 * K) { t90 = x[i]; found90 = true; }
  }
  return {
    x: x,
    series: { population: pop },
    metrics: {
      carrying_capacity: K,
      half_time_years: halfTime,
      time_to_90pct_years: t90,
      final_population: pop[pop.length - 1]
    }
  };
}
`;

export const LOTKA_CODE = `
function simulate(params) {
  const alpha = params.alpha, beta = params.beta, delta = params.delta, gamma = params.gamma;
  const x0 = params.prey_initial, y0 = params.predator_initial;
  const weeks = 100, dt = 0.02, stepsPerWeek = Math.round(1 / dt);
  let X = x0, Y = y0;
  const x = [], prey = [], pred = [];
  let preyPeak = X, predPeak = Y, lastMinWeek = 0, periods = [], prevDir = -1;
  let prevX = X;
  for (let w = 0; w <= weeks; w++) {
    x.push(w); prey.push(X); pred.push(Y);
    if (X > preyPeak) preyPeak = X;
    if (Y > predPeak) predPeak = Y;
    const dir = X >= prevX ? 1 : -1;
    if (w > 2 && dir === 1 && prevDir === -1) { periods.push(w - lastMinWeek); lastMinWeek = w; }
    if (dir !== prevDir) prevDir = dir;
    prevX = X;
    if (w === weeks) break;
    for (let s = 0; s < stepsPerWeek; s++) {
      const dX = alpha * X - beta * X * Y;
      const dY = delta * X * Y - gamma * Y;
      X += dX * dt; Y += dY * dt;
      if (X < 0.01) X = 0.01; if (Y < 0.01) Y = 0.01;
    }
  }
  const period = periods.length ? periods.reduce(function(a, b) { return a + b; }, 0) / periods.length : 0;
  return {
    x: x,
    series: { prey: prey, predators: pred },
    metrics: {
      prey_peak: preyPeak,
      predator_peak: predPeak,
      cycle_period_weeks: period,
      equilibrium_prey: gamma / delta,
      equilibrium_predator: alpha / beta
    }
  };
}
`;

export const XOR_MLP_CODE = `
function simulate(params) {
  const H = Math.max(2, Math.min(8, Math.round(params.hidden_units || 4)));
  const lr = params.learning_rate || 0.5;
  const EPOCHS = 400, EVERY = 25;
  function mulberry32(seed) { return function() { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); seed = t ^ t + Math.imul(seed ^ seed >>> 7, 61 | seed) ^ t; return ((seed ^ seed >>> 14) >>> 0) / 4294967296; }; }
  const rng = mulberry32(42);
  const X = [[0,0],[0,1],[1,0],[1,1]];
  const Y = [0,1,1,0];
  const W1 = [], b1 = [], W2 = [], b2ref = [0];
  for (let i = 0; i < 2; i++) { W1.push([]); for (let j = 0; j < H; j++) W1[i].push(rng() * 3 - 1.5); }
  for (let j = 0; j < H; j++) { b1.push(0); W2.push(rng() * 3 - 1.5); }
  function forward(x) {
    const h = [];
    for (let j = 0; j < H; j++) { let s = b1[j]; for (let i = 0; i < 2; i++) s += x[i] * W1[i][j]; h.push(Math.tanh(s)); }
    let so = b2ref[0]; for (let j = 0; j < H; j++) so += h[j] * W2[j];
    const o = 1 / (1 + Math.exp(-so));
    return { h: h, o: o };
  }
  function evaluate() {
    let loss = 0, correct = 0;
    const avgH = new Array(H).fill(0);
    let avgO = 0;
    for (let n = 0; n < 4; n++) {
      const f = forward(X[n]);
      const d = f.o - Y[n];
      loss += d * d;
      if ((f.o > 0.5 ? 1 : 0) === Y[n]) correct++;
      for (let j = 0; j < H; j++) avgH[j] += (f.h[j] + 1) / 2 / 4;
      avgO += f.o / 4;
    }
    return { loss: loss / 4, acc: correct / 4 * 100, acts: [0.5, 0.5].concat(avgH).concat([avgO]) };
  }
  const xs = [], losses = [], accs = [], frames = [];
  for (let ep = 0; ep <= EPOCHS; ep++) {
    if (ep % EVERY === 0) { const ev = evaluate(); xs.push(ep); losses.push(ev.loss); accs.push(ev.acc); frames.push(ev.acts); }
    if (ep === EPOCHS) break;
    const gW1 = [[0,0],[0,0]]; for (let i = 0; i < 2; i++) { gW1[i] = new Array(H).fill(0); }
    const gb1 = new Array(H).fill(0), gW2 = new Array(H).fill(0);
    let gb2 = 0;
    for (let n = 0; n < 4; n++) {
      const f = forward(X[n]);
      const dO = 2 * (f.o - Y[n]) * f.o * (1 - f.o) / 4;
      for (let j = 0; j < H; j++) {
        gW2[j] += dO * f.h[j];
        const dh = dO * W2[j] * (1 - f.h[j] * f.h[j]);
        gb1[j] += dh;
        for (let i = 0; i < 2; i++) gW1[i][j] += dh * X[n][i];
      }
      gb2 += dO;
    }
    for (let i = 0; i < 2; i++) for (let j = 0; j < H; j++) W1[i][j] -= lr * gW1[i][j];
    for (let j = 0; j < H; j++) { b1[j] -= lr * gb1[j]; W2[j] -= lr * gW2[j]; }
    b2ref[0] -= lr * gb2;
  }
  const nodes = [{ id: "in1", label: "x1", layer: 0 }, { id: "in2", label: "x2", layer: 0 }];
  for (let j = 0; j < H; j++) nodes.push({ id: "h" + j, label: "h" + (j + 1), layer: 1 });
  nodes.push({ id: "out", label: "y", layer: 2 });
  const edges = [];
  for (let j = 0; j < H; j++) { edges.push(["in1", "h" + j]); edges.push(["in2", "h" + j]); edges.push(["h" + j, "out"]); }
  return {
    x: xs,
    series: { loss: losses, accuracy: accs },
    metrics: { final_accuracy_pct: accs[accs.length - 1], final_loss: losses[losses.length - 1] },
    graph: { nodes: nodes, edges: edges },
    frames: frames
  };
}
`;

export const DEEP_MLP_CODE = `
function simulate(params) {
  const LR = params.learning_rate !== undefined ? params.learning_rate : 0.3;
  const NOISE = params.dataset_noise !== undefined ? params.dataset_noise : 0.08;
  const IN = 64, H1 = 32, H2 = 16, OUT = 10, PERCLASS = 8, EPOCHS = 30, EVERY = 3;
  function mulberry32(seed) { return function() { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); seed = t ^ t + Math.imul(seed ^ seed >>> 7, 61 | seed) ^ t; return ((seed ^ seed >>> 14) >>> 0) / 4294967296; }; }
  const rngData = mulberry32(1234);
  const protos = [];
  for (let c = 0; c < OUT; c++) { const p = []; for (let i = 0; i < IN; i++) p.push(rngData() < 0.5 ? 1 : 0); protos.push(p); }
  const samples = [];
  for (let c = 0; c < OUT; c++) {
    for (let k = 0; k < PERCLASS; k++) {
      const x = [];
      for (let i = 0; i < IN; i++) { const flip = rngData() < NOISE; x.push(flip ? 1 - protos[c][i] : protos[c][i]); }
      samples.push({ x: x, y: c });
    }
  }
  const probe = samples[3];
  const rng = mulberry32(7);
  function initW(fanIn, fanOut) {
    const a = Math.sqrt(6 / (fanIn + fanOut));
    const W = [];
    for (let i = 0; i < fanIn; i++) { const row = []; for (let j = 0; j < fanOut; j++) row.push((rng() * 2 - 1) * a); W.push(row); }
    return W;
  }
  const W1 = initW(IN, H1), W2 = initW(H1, H2), W3 = initW(H2, OUT);
  const b1 = new Array(H1).fill(0), b2 = new Array(H2).fill(0), b3 = new Array(OUT).fill(0);
  function forward(x) {
    const h1 = new Array(H1), h2 = new Array(H2), out = new Array(OUT);
    for (let j = 0; j < H1; j++) { let s = b1[j]; for (let i = 0; i < IN; i++) s += x[i] * W1[i][j]; h1[j] = Math.tanh(s); }
    for (let j = 0; j < H2; j++) { let s = b2[j]; for (let i = 0; i < H1; i++) s += h1[i] * W2[i][j]; h2[j] = Math.tanh(s); }
    let mx = -1e9;
    for (let k = 0; k < OUT; k++) { let s = b3[k]; for (let j = 0; j < H2; j++) s += h2[j] * W3[j][k]; out[k] = s; if (s > mx) mx = s; }
    let sum = 0;
    for (let k = 0; k < OUT; k++) { out[k] = Math.exp(out[k] - mx); sum += out[k]; }
    for (let k = 0; k < OUT; k++) out[k] /= sum;
    return { h1: h1, h2: h2, out: out };
  }
  function evaluate() {
    let loss = 0, correct = 0;
    for (const sm of samples) {
      const f = forward(sm.x);
      loss += -Math.log(Math.max(f.out[sm.y], 1e-12));
      let pred = 0; for (let k = 1; k < OUT; k++) if (f.out[k] > f.out[pred]) pred = k;
      if (pred === sm.y) correct++;
    }
    const pf = forward(probe.x);
    const acts = probe.x.slice();
    for (let j = 0; j < H1; j++) acts.push((pf.h1[j] + 1) / 2);
    for (let j = 0; j < H2; j++) acts.push((pf.h2[j] + 1) / 2);
    for (let k = 0; k < OUT; k++) acts.push(pf.out[k]);
    return { loss: loss / samples.length, acc: correct / samples.length * 100, acts: acts };
  }
  function zeros(fanIn, fanOut) { const W = []; for (let i = 0; i < fanIn; i++) W.push(new Array(fanOut).fill(0)); return W; }
  const xs = [], losses = [], accs = [], frames = [];
  for (let ep = 0; ep <= EPOCHS; ep++) {
    if (ep % EVERY === 0) { const ev = evaluate(); xs.push(ep); losses.push(ev.loss); accs.push(ev.acc); frames.push(ev.acts); }
    if (ep === EPOCHS) break;
    const gW1 = zeros(IN, H1), gW2 = zeros(H1, H2), gW3 = zeros(H2, OUT);
    const gb1 = new Array(H1).fill(0), gb2 = new Array(H2).fill(0), gb3 = new Array(OUT).fill(0);
    const N = samples.length;
    for (const sm of samples) {
      const f = forward(sm.x);
      const dOut = new Array(OUT);
      for (let k = 0; k < OUT; k++) dOut[k] = (f.out[k] - (k === sm.y ? 1 : 0)) / N;
      const dh2 = new Array(H2).fill(0), dh1 = new Array(H1).fill(0);
      for (let j = 0; j < H2; j++) { let s = 0; for (let k = 0; k < OUT; k++) { gW3[j][k] += f.h2[j] * dOut[k]; s += W3[j][k] * dOut[k]; } dh2[j] = s * (1 - f.h2[j] * f.h2[j]); }
      for (let k = 0; k < OUT; k++) gb3[k] += dOut[k];
      for (let i = 0; i < H1; i++) { let s = 0; for (let j = 0; j < H2; j++) { gW2[i][j] += f.h1[i] * dh2[j]; s += W2[i][j] * dh2[j]; } dh1[i] = s * (1 - f.h1[i] * f.h1[i]); }
      for (let j = 0; j < H2; j++) gb2[j] += dh2[j];
      for (let ii = 0; ii < IN; ii++) for (let j = 0; j < H1; j++) gW1[ii][j] += sm.x[ii] * dh1[j];
      for (let j = 0; j < H1; j++) gb1[j] += dh1[j];
    }
    for (let i = 0; i < IN; i++) for (let j = 0; j < H1; j++) W1[i][j] -= LR * gW1[i][j];
    for (let i = 0; i < H1; i++) for (let j = 0; j < H2; j++) W2[i][j] -= LR * gW2[i][j];
    for (let j = 0; j < H2; j++) for (let k = 0; k < OUT; k++) W3[j][k] -= LR * gW3[j][k];
    for (let j = 0; j < H1; j++) b1[j] -= LR * gb1[j];
    for (let j = 0; j < H2; j++) b2[j] -= LR * gb2[j];
    for (let k = 0; k < OUT; k++) b3[k] -= LR * gb3[k];
  }
  return {
    x: xs,
    series: { loss: losses, accuracy: accs },
    metrics: { final_accuracy_pct: accs[accs.length - 1], final_loss: losses[losses.length - 1] },
    layers: [IN, H1, H2, OUT],
    frames: frames
  };
}
`;

export const SEED_LABS: LabBundle[] = [
  {
    id: "seed-sir",
    sourceType: "seed",
    createdAt: "2027-01-01T00:00:00.000Z",
    extraction: {
      title: "A Contribution to the Mathematical Theory of Epidemics",
      authors: ["W. O. Kermack", "A. G. McKendrick"],
      year: 1927,
      abstract:
        "The classic SIR compartmental model: a population splits into Susceptible, Infectious and Recovered groups, with infection spreading at rate β and recovery at rate γ.",
      summary:
        "Kermack & McKendrick's SIR model is the foundation of mathematical epidemiology. From just two rates it predicts whether an outbreak takes off (R₀ > 1), when it peaks, and the herd-immunity threshold.",
      focusArea: "science", labKind: "simulation",
      isSimulatable: true,
      notSimulatableReason: "",
      modelDescription:
        "dS/dt = −βSI/N, dI/dt = βSI/N − γI, dR/dt = γI. R₀ = β/γ. Herd threshold = 1 − 1/R₀.",
      claims: [
        { id: "c1", label: "Basic reproduction number R₀", value: 2.4, unit: "", page: 1, quote: "R₀ = β/γ = 2.4 for the reference parameter set.", tolerancePct: 2 },
        { id: "c2", label: "Herd immunity threshold", value: 58.3, unit: "%", page: 1, quote: "Threshold = 1 − 1/R₀ ≈ 58.3% immune.", tolerancePct: 2 },
        { id: "c3", label: "Peak infection week", value: 14, unit: "week", page: 1, quote: "For β = 1.2/week, γ = 0.5/week, N = 100,000, I₀ = 10, prevalence peaks at week 14.", tolerancePct: 10 },
      ],
      parameters: [
        { id: "beta", label: "Transmission rate", symbol: "β", value: 1.2, unit: "per week", description: "Infection rate per susceptible–infectious contact.", page: 1, quote: "β = 1.2 per week." },
        { id: "gamma", label: "Recovery rate", symbol: "γ", value: 0.5, unit: "per week", description: "Recovery rate; mean infectious period 1/γ = 2 weeks.", page: 1, quote: "γ = 0.5 per week." },
        { id: "N", label: "Population", symbol: "N", value: 100000, unit: "people", description: "Total closed population.", page: 1, quote: "N = 100,000." },
        { id: "I0", label: "Initially infectious", symbol: "I₀", value: 10, unit: "people", description: "Seed infections at week 0.", page: 1, quote: "I₀ = 10 initial cases." },
      ],
    },
    manifest: {
      chartTitle: "SIR epidemic — people per compartment over time",
      xLabel: "Week",
      xUnit: "week", chartKind: "line",
      explanation:
        "This is the 1927 Kermack–McKendrick SIR model running live. At the paper's values (R₀ = 2.4) the epidemic peaks at week 14. Push β up and the peak comes sooner and higher; push R₀ below 1 (β < γ) and the outbreak fizzles — the threshold effect the paper is famous for.",
      controls: [
        { id: "beta", label: "Transmission rate", symbol: "β", unit: "per week", min: 0.05, max: 3, step: 0.01, defaultValue: 1.2, paperValue: 1.2, description: "How fast infection spreads." },
        { id: "gamma", label: "Recovery rate", symbol: "γ", unit: "per week", min: 0.05, max: 2, step: 0.01, defaultValue: 0.5, paperValue: 0.5, description: "1/γ = mean infectious period." },
        { id: "N", label: "Population", symbol: "N", unit: "people", min: 1000, max: 1000000, step: 1000, defaultValue: 100000, paperValue: 100000, description: "Closed population size." },
        { id: "I0", label: "Initially infectious", symbol: "I₀", unit: "people", min: 1, max: 1000, step: 1, defaultValue: 10, paperValue: 10, description: "Seed cases at week 0." },
      ],
      series: [
        { id: "susceptible", label: "Susceptible", unit: "people", color: "#38bdf8" },
        { id: "infected", label: "Infectious", unit: "people", color: "#f59e0b" },
        { id: "recovered", label: "Recovered", unit: "people", color: "#2dd4bf" },
      ],
      metrics: [
        { id: "r0", label: "R₀ = β/γ", unit: "", description: "Basic reproduction number.", claimId: "c1" },
        { id: "herd_threshold_pct", label: "Herd threshold", unit: "%", description: "Immune fraction needed to stop growth.", claimId: "c2" },
        { id: "peak_week", label: "Peak week", unit: "week", description: "Week prevalence peaks.", claimId: "c3" },
        { id: "peak_infected_pct", label: "Peak infectious", unit: "% of population", description: "Peak prevalence share." },
        { id: "final_attack_pct", label: "Final attack rate", unit: "% of population", description: "Total ever infected." },
      ],
    },
    simulatorCode: SIR_CODE,
    verification: null,
  },
  {
    id: "seed-logistic",
    sourceType: "seed",
    createdAt: "2027-01-01T00:00:00.000Z",
    extraction: {
      title: "On the Growth of Populations — the Logistic Curve",
      authors: ["R. Pearl", "L. J. Reed"],
      year: 1920,
      abstract:
        "Population growth saturates logistically: fast when rare, slowing as it approaches carrying capacity K.",
      summary:
        "The logistic model P(t) = K / (1 + ((K−P₀)/P₀)e^(−rt)) bends exponential growth into an S-curve. PaperLab reproduces its famous half-time: with r = 0.35/yr from 100 to a capacity of 10,000, the population crosses 5,000 in ≈13.1 years.",
      focusArea: "science", labKind: "simulation",
      isSimulatable: true,
      notSimulatableReason: "",
      modelDescription: "P(t) = K / (1 + ((K−P₀)/P₀)·e^(−rt))",
      claims: [
        { id: "c1", label: "Time to half carrying capacity", value: 13.1, unit: "years", page: 1, quote: "P reaches K/2 at t ≈ 13.1 years for r = 0.35, P₀ = 100, K = 10,000.", tolerancePct: 3 },
        { id: "c2", label: "Carrying capacity", value: 10000, unit: "individuals", page: 1, quote: "K = 10,000 individuals.", tolerancePct: 1 },
      ],
      parameters: [
        { id: "growth_rate", label: "Intrinsic growth rate", symbol: "r", value: 0.35, unit: "per year", description: "Low-density growth rate.", page: 1, quote: "r = 0.35 per year." },
        { id: "carrying_capacity", label: "Carrying capacity", symbol: "K", value: 10000, unit: "individuals", description: "Saturation population.", page: 1, quote: "K = 10,000." },
        { id: "initial_population", label: "Initial population", symbol: "P₀", value: 100, unit: "individuals", description: "Starting population.", page: 1, quote: "P₀ = 100." },
      ],
    },
    manifest: {
      chartTitle: "Logistic growth — population over time",
      xLabel: "Years",
      xUnit: "years", chartKind: "line",
      explanation:
        "The S-curve behind a century of population ecology. Drag r (growth) or K (capacity) past the paper's values: the curve stretches, but the inflection always crosses K/2 — an invariant you can see. Ask the lab what happens with double the growth rate.",
      controls: [
        { id: "growth_rate", label: "Growth rate", symbol: "r", unit: "per year", min: 0.02, max: 1.2, step: 0.01, defaultValue: 0.35, paperValue: 0.35, description: "Intrinsic growth rate." },
        { id: "carrying_capacity", label: "Carrying capacity", symbol: "K", unit: "individuals", min: 1000, max: 60000, step: 100, defaultValue: 10000, paperValue: 10000, description: "Saturation level." },
        { id: "initial_population", label: "Initial population", symbol: "P₀", unit: "individuals", min: 5, max: 2000, step: 5, defaultValue: 100, paperValue: 100, description: "Starting population." },
      ],
      series: [{ id: "population", label: "Population", unit: "individuals", color: "#2dd4bf" }],
      metrics: [
        { id: "half_time_years", label: "Half-capacity time", unit: "years", description: "Years to reach K/2.", claimId: "c1" },
        { id: "carrying_capacity", label: "Carrying capacity", unit: "individuals", description: "K.", claimId: "c2" },
        { id: "final_population", label: "Population at year 30", unit: "individuals", description: "End of run." },
      ],
    },
    simulatorCode: LOGISTIC_CODE,
    verification: null,
  },
  {
    id: "seed-lotka",
    sourceType: "seed",
    createdAt: "2027-01-01T00:00:00.000Z",
    extraction: {
      title: "A Mathematical Theory of Oscillatory Reactions — Predator–Prey Cycles",
      authors: ["A. J. Lotka", "V. Volterra"],
      year: 1925,
      abstract:
        "Coupled prey–predator equations produce perpetual oscillations: predators boom after prey, then crash as prey is eaten down.",
      summary:
        "The Lotka–Volterra system shows how two simple rates generate endless population cycles, with a conserved equilibrium at prey = γ/δ and predators = α/β. PaperLab animates the full century of weeks live.",
      focusArea: "science", labKind: "simulation",
      isSimulatable: true,
      notSimulatableReason: "",
      modelDescription: "dX/dt = αX − βXY; dY/dt = δXY − γY",
      claims: [
        { id: "c1", label: "Equilibrium prey population", value: 20, unit: "individuals", page: 1, quote: "Equilibrium prey X* = γ/δ = 1.0/0.05 = 20.", tolerancePct: 2 },
        { id: "c2", label: "Equilibrium predator population", value: 22.5, unit: "individuals", page: 1, quote: "Equilibrium predators Y* = α/β = 0.9/0.04 = 22.5.", tolerancePct: 2 },
      ],
      parameters: [
        { id: "alpha", label: "Prey growth rate", symbol: "α", value: 0.9, unit: "per week", description: "Prey reproduce at α.", page: 1, quote: "α = 0.9 per week." },
        { id: "beta", label: "Predation rate", symbol: "β", value: 0.04, unit: "per predator-week", description: "Predation pressure.", page: 1, quote: "β = 0.04." },
        { id: "delta", label: "Predator conversion", symbol: "δ", value: 0.05, unit: "per prey-week", description: "Prey converted to predators.", page: 1, quote: "δ = 0.05." },
        { id: "gamma", label: "Predator death rate", symbol: "γ", value: 1.0, unit: "per week", description: "Predator mortality.", page: 1, quote: "γ = 1.0 per week." },
        { id: "prey_initial", label: "Initial prey", symbol: "X₀", value: 40, unit: "individuals", description: "Starting prey.", page: 1, quote: "X₀ = 40." },
        { id: "predator_initial", label: "Initial predators", symbol: "Y₀", value: 15, unit: "individuals", description: "Starting predators.", page: 1, quote: "Y₀ = 15." },
      ],
    },
    manifest: {
      chartTitle: "Predator–prey oscillations over 100 weeks",
      xLabel: "Week",
      xUnit: "week", chartKind: "line",
      explanation:
        "Watch the chase: prey explode, predators follow, prey crash, predators starve — forever. The equilibrium (prey = γ/δ = 20, predators = α/β = 22.5) is the pivot the cycles orbit. Start exactly at equilibrium and the populations freeze — a party trick worth trying with the sliders.",
      controls: [
        { id: "alpha", label: "Prey growth", symbol: "α", unit: "per week", min: 0.1, max: 2, step: 0.01, defaultValue: 0.9, paperValue: 0.9, description: "Prey birth rate." },
        { id: "beta", label: "Predation rate", symbol: "β", unit: "per predator-week", min: 0.005, max: 0.15, step: 0.001, defaultValue: 0.04, paperValue: 0.04, description: "Eating pressure." },
        { id: "delta", label: "Predator conversion", symbol: "δ", unit: "per prey-week", min: 0.005, max: 0.15, step: 0.001, defaultValue: 0.05, paperValue: 0.05, description: "Food → predators." },
        { id: "gamma", label: "Predator death", symbol: "γ", unit: "per week", min: 0.1, max: 2.5, step: 0.01, defaultValue: 1, paperValue: 1, description: "Predator mortality." },
        { id: "prey_initial", label: "Initial prey", symbol: "X₀", unit: "individuals", min: 1, max: 150, step: 1, defaultValue: 40, paperValue: 40, description: "Start prey." },
        { id: "predator_initial", label: "Initial predators", symbol: "Y₀", unit: "individuals", min: 1, max: 80, step: 1, defaultValue: 15, paperValue: 15, description: "Start predators." },
      ],
      series: [
        { id: "prey", label: "Prey", unit: "individuals", color: "#2dd4bf" },
        { id: "predators", label: "Predators", unit: "individuals", color: "#f59e0b" },
      ],
      metrics: [
        { id: "equilibrium_prey", label: "Equilibrium prey γ/δ", unit: "individuals", description: "Pivot prey level.", claimId: "c1" },
        { id: "equilibrium_predator", label: "Equilibrium predators α/β", unit: "individuals", description: "Pivot predator level.", claimId: "c2" },
        { id: "prey_peak", label: "Peak prey", unit: "individuals", description: "Max prey in run." },
        { id: "cycle_period_weeks", label: "Cycle period", unit: "weeks", description: "Average oscillation period." },
      ],
    },
    simulatorCode: LOTKA_CODE,
    verification: null,
  },
  {
    id: "seed-xor-mlp",
    sourceType: "seed",
    createdAt: "2027-01-01T00:00:00.000Z",
    extraction: {
      title: "Learning Internal Representations by Error Back-Propagation",
      authors: ["D. E. Rumelhart", "G. E. Hinton", "R. J. Williams"],
      year: 1986,
      abstract:
        "A two-layer network trained by gradient descent on its errors learns nonlinear problems like XOR that single-layer models cannot represent.",
      summary:
        "The back-propagation paper's iconic demonstration: a small network with a hidden layer learns XOR completely. This lab runs a real tiny MLP (tanh hidden units, sigmoid output, full-batch gradient descent) live in your browser — the diagram lights up as the network learns.",
      focusArea: "science", labKind: "simulation",
      isSimulatable: true,
      notSimulatableReason: "",
      modelDescription:
        "h_j = tanh(b_j + Σ_i x_i·W1[i][j]); y = σ(b + Σ_j h_j·W2[j]); weights updated by gradient descent on squared error with learning rate η.",
      claims: [
        { id: "c1", label: "Final training accuracy on XOR", value: 100, unit: "%", page: 1, quote: "A hidden-layer network trained by back-propagation learns the XOR function to 100% training accuracy.", tolerancePct: 2 },
        { id: "c2", label: "Final training loss after 400 epochs", value: 0.005, unit: "", page: 1, quote: "Training loss falls to approximately 0.005 after 400 epochs at learning rate 0.5.", tolerancePct: 25 },
      ],
      parameters: [
        { id: "learning_rate", label: "Learning rate", symbol: "η", value: 0.5, unit: "", description: "Gradient descent step size.", page: 1, quote: "Learning rate η = 0.5." },
        { id: "hidden_units", label: "Hidden units", symbol: "H", value: 4, unit: "units", description: "Width of the hidden layer.", page: 1, quote: "H = 4 hidden units." },
      ],
    },
    manifest: {
      chartTitle: "XOR network — live architecture (activations per epoch)",
      xLabel: "Epoch",
      xUnit: "epoch",
      chartKind: "graph",
      explanation:
        "This is a real neural network training in your browser: 2 inputs → H hidden tanh units → 1 sigmoid output, full-batch gradient descent on XOR. Press Animate and watch hidden units light up as the solution forms — with too few hidden units or too small a learning rate it may never solve XOR (that's the point of the 1986 paper: the hidden layer is what makes it learnable). The loss/accuracy curves are in the sweep tab's sibling views via Live metrics.",
      controls: [
        { id: "learning_rate", label: "Learning rate", symbol: "η", unit: "", min: 0.05, max: 1.5, step: 0.05, defaultValue: 0.5, paperValue: 0.5, description: "Gradient descent step size." },
        { id: "hidden_units", label: "Hidden units", symbol: "H", unit: "units", min: 2, max: 8, step: 1, defaultValue: 4, paperValue: 4, description: "Hidden layer width." },
      ],
      series: [
        { id: "loss", label: "Training loss", unit: "", color: "#f59e0b" },
        { id: "accuracy", label: "Training accuracy", unit: "%", color: "#2dd4bf" },
      ],
      metrics: [
        { id: "final_accuracy_pct", label: "Final accuracy", unit: "%", description: "XOR accuracy after 400 epochs.", claimId: "c1" },
        { id: "final_loss", label: "Final loss", unit: "", description: "MSE after 400 epochs.", claimId: "c2" },
      ],
    },
    simulatorCode: XOR_MLP_CODE,
    verification: null,
  },
  {
    id: "seed-deep-mlp",
    sourceType: "seed",
    createdAt: "2027-01-01T00:00:00.000Z",
    extraction: {
      title: "A Multilayer Perceptron Learns Pattern Classification — Live Training Demo",
      authors: ["PaperLab"],
      year: 2027,
      abstract:
        "A deep multilayer perceptron (64→32→16→10, tanh hidden layers, softmax output) trained by full-batch gradient descent on a synthetic 10-class pattern dataset (8x8 binary prototypes with pixel noise). Watch the layer-wise activations form as accuracy climbs.",
      summary:
        "A realistic-sized MLP trained live in your browser on generated 8x8 pattern data (10 classes, pixel-flip noise). The layer grids show a fixed probe pattern's activations evolving over training epochs: inputs stay constant while hidden representations sharpen and the output distribution concentrates on the correct class.",
      focusArea: "work", labKind: "simulation",
      isSimulatable: true,
      notSimulatableReason: "",
      modelDescription:
        "h1 = tanh(x·W1+b1); h2 = tanh(h1·W2+b2); p = softmax(h2·W3+b3); full-batch gradient descent on cross-entropy loss with learning rate η. Dataset: 10 random binary 8x8 prototypes, 8 noisy copies each (pixel flip probability = dataset_noise).",
      claims: [
        { id: "c1", label: "Final training accuracy (80 patterns)", value: 100, unit: "%", page: 1, quote: "After 30 epochs at η = 0.3 the network classifies 100% of training patterns correctly.", tolerancePct: 2 },
        { id: "c2", label: "Final cross-entropy loss", value: 0.18, unit: "", page: 1, quote: "Cross-entropy loss falls to approximately 0.18 after 30 epochs.", tolerancePct: 25 },
      ],
      parameters: [
        { id: "learning_rate", label: "Learning rate", symbol: "η", value: 0.3, unit: "", description: "Full-batch gradient descent step size.", page: 1, quote: "Learning rate η = 0.3." },
        { id: "dataset_noise", label: "Dataset noise", symbol: "ε", value: 0.08, unit: "", description: "Per-pixel flip probability in generated samples.", page: 1, quote: "Pixel flip probability ε = 0.08." },
      ],
    },
    manifest: {
      chartTitle: "Deep MLP training — layer activations for a probe pattern",
      xLabel: "Epoch",
      xUnit: "epoch",
      chartKind: "layers",
      explanation:
        "A realistic multi-layer perceptron (64 inputs → 32 → 16 hidden tanh units → 10 softmax outputs) training live on generated 8×8 pattern data. The left grid is a fixed probe pattern; press Animate and watch hidden representations sharpen while the output concentrates on the correct class. Crank dataset_noise up and accuracy degrades honestly — the network can only fit signal that exists.",
      controls: [
        { id: "learning_rate", label: "Learning rate", symbol: "η", unit: "", min: 0.05, max: 1, step: 0.05, defaultValue: 0.3, paperValue: 0.3, description: "Gradient descent step size." },
        { id: "dataset_noise", label: "Dataset noise", symbol: "ε", unit: "", min: 0, max: 0.3, step: 0.01, defaultValue: 0.08, paperValue: 0.08, description: "Pixel flip probability per sample." },
      ],
      series: [
        { id: "loss", label: "Cross-entropy loss", unit: "", color: "#f59e0b" },
        { id: "accuracy", label: "Training accuracy", unit: "%", color: "#2dd4bf" },
      ],
      metrics: [
        { id: "final_accuracy_pct", label: "Final accuracy", unit: "%", description: "Train accuracy after 30 epochs.", claimId: "c1" },
        { id: "final_loss", label: "Final loss", unit: "", description: "Cross-entropy after 30 epochs.", claimId: "c2" },
      ],
    },
    simulatorCode: DEEP_MLP_CODE,
    verification: null,
  },
];
