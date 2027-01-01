import { SEED_LABS } from "../src/lib/seeds";
import { runSimulatorServer } from "../src/lib/simulate-server";

const lab = SEED_LABS.find((l) => l.id === "seed-xor-mlp")!;
const out = runSimulatorServer(lab.simulatorCode, { learning_rate: 0.5, hidden_units: 4 });
console.log("metrics:", out.metrics);
console.log("series loss[0..4]:", out.series.loss.slice(0, 5));
console.log("series acc[0..4]:", out.series.accuracy.slice(0, 5));
console.log("graph nodes:", out.graph?.nodes.length, "edges:", out.graph?.edges.length);
console.log("frames:", out.frames?.length, "frame0:", out.frames?.[0].map((v) => Math.round(v * 100) / 100));
console.log("frameLast:", out.frames?.at(-1)?.map((v) => Math.round(v * 100) / 100));
// Degenerate settings should fail to learn (the honest contrast):
const weak = runSimulatorServer(lab.simulatorCode, { learning_rate: 0.05, hidden_units: 2 });
console.log("weak (lr=0.05,H=2) final acc:", weak.metrics.final_accuracy_pct, "loss:", weak.metrics.final_loss);
