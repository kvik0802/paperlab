import "dotenv/config";
import { SEED_LABS } from "../src/lib/seeds";
import { runSimulatorServer, baselineParams, verifyLab } from "../src/lib/simulate-server";

let allPass = true;
for (const lab of SEED_LABS) {
  const out = runSimulatorServer(lab.simulatorCode, baselineParams(lab.manifest));
  console.log(`\n== ${lab.id} ==`);
  console.log("series lens:", Object.fromEntries(Object.entries(out.series).map(([k, v]) => [k, v.length])));
  console.log("x len:", out.x?.length, "x[0..2]:", out.x?.slice(0, 3), "x[last]:", out.x?.at(-1));
  console.log("metrics:", out.metrics);
  const report = verifyLab(lab.simulatorCode, lab.manifest, lab.extraction.claims, 1);
  for (const r of report.rows) {
    console.log(
      `  ${r.pass ? "PASS" : "FAIL"} ${r.label}: paper=${r.paperValue}${r.unit} sim=${r.simValue} err=${r.errorPct?.toFixed(2)}% tol=${r.tolerancePct}%`,
    );
    if (!r.pass) allPass = false;
  }
}
console.log(allPass ? "\nALL SEEDS PASS" : "\nSOME SEEDS FAIL — tune claims");
process.exit(allPass ? 0 : 1);
