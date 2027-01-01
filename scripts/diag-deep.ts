import { SEED_LABS } from "../src/lib/seeds";
import { runSimulatorServer } from "../src/lib/simulate-server";

const lab = SEED_LABS.find((l) => l.id === "seed-deep-mlp")!;
for (const [label, params] of [
  ["default", { learning_rate: 0.3, dataset_noise: 0.08 }],
  ["noisy-0.25", { learning_rate: 0.3, dataset_noise: 0.25 }],
  ["slow-lr", { learning_rate: 0.05, dataset_noise: 0.08 }],
] as const) {
  const t0 = Date.now();
  const out = runSimulatorServer(lab.simulatorCode, params, 20000);
  console.log(
    `${label}: ${Date.now() - t0}ms acc=${out.metrics.final_accuracy_pct} loss=${out.metrics.final_loss} layers=${JSON.stringify(out.layers)} frames=${out.frames?.length} frameLen=${out.frames?.[0].length}`,
  );
}
