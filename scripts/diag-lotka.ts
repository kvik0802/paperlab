import { SEED_LABS } from "../src/lib/seeds";
import { runSimulatorServer } from "../src/lib/simulate-server";

const lab = SEED_LABS.find((l) => l.id === "seed-lotka")!;
const out = runSimulatorServer(lab.simulatorCode, {
  alpha: 0.9,
  beta: 0.04,
  delta: 0.05,
  gamma: 1,
  prey_initial: 40,
  predator_initial: 15,
});
console.log("prey[0..12]:", out.series.prey.slice(0, 13).map((v) => Math.round(v * 10) / 10));
console.log("pred[0..12]:", out.series.predators.slice(0, 13).map((v) => Math.round(v * 10) / 10));
console.log("preyMax:", Math.max(...out.series.prey), "predMax:", Math.max(...out.series.predators));
