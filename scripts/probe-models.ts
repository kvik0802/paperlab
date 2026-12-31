import { config } from "dotenv";
config({ path: ".env.local" });
config();
import { GoogleGenAI } from "@google/genai";

const CANDIDATES = [
  "gemini-3.5-flash-lite",
  "gemini-4-helium",
  "gemini-3.8-flash",
];

async function main() {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  for (const model of CANDIDATES) {
    const t0 = Date.now();
    try {
      const interaction = await ai.interactions.create({
        model,
        input: "Reply with exactly the word: OK",
        generation_config: { max_output_tokens: 64, thinking_level: "low" },
      });
      console.log(`${model}: ${Date.now() - t0}ms -> ${JSON.stringify(interaction.output_text)}`);
    } catch (err) {
      console.log(`${model}: ${Date.now() - t0}ms ERROR ${err instanceof Error ? err.message.slice(0, 200) : err}`);
    }
  }
}

main().catch((err) => {
  console.error("PROBE FAILED", err);
  process.exit(1);
});
