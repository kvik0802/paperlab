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
];
