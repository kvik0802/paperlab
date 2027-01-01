import lab from "../src/lib/bundled-labs/arxiv-1502-02444.json";
import { verifyLab, baselineParams } from "../src/lib/simulate-server";
import type { LabBundle } from "../src/lib/types";

const bundle = lab as unknown as LabBundle;
const report = verifyLab(
  bundle.simulatorCode,
  bundle.manifest,
  bundle.extraction.claims,
  1,
);
console.log(`receipt: ${report.passedCount}/${report.total}`);
for (const r of report.rows) {
  console.log(
    `${r.pass ? "PASS" : "FAIL"} ${r.label}: paper=${r.paperValue} sim=${r.simValue} err=${r.errorPct?.toFixed(1)}%`,
  );
}
console.log("baseline params:", baselineParams(bundle.manifest));
