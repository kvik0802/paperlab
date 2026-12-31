import { config } from "dotenv";
config({ path: ".env.local" });
config();
import { readFileSync } from "node:fs";
import { extractFromPdf } from "../src/lib/gemini";

async function main() {
  const pdf = readFileSync(
    String.raw`C:\Users\vicky\AppData\Local\Temp\opencode\test-sir-paper.pdf`,
  );
  const b64 = pdf.toString("base64");
  console.log("pdf bytes", pdf.length, "b64 len", b64.length);
  const t0 = Date.now();
  const extraction = await extractFromPdf(b64);
  console.log(`extract: ${Date.now() - t0}ms`);
  console.log("title:", extraction.title);
  console.log("simulatable:", extraction.isSimulatable);
  console.log("claims:", JSON.stringify(extraction.claims, null, 1).slice(0, 1500));
  console.log("params:", extraction.parameters.map((p) => `${p.id}=${p.value}`).join(", "));
}

main().catch((err) => {
  console.error("EXTRACT FAILED:", err instanceof Error ? err.message : err);
  process.exit(1);
});
