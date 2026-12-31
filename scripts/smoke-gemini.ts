import { config } from "dotenv";
config({ path: ".env.local" });
config();
import { GoogleGenAI } from "@google/genai";

const MODEL = process.env.GEMINI_MODEL ?? "gemini-4-hydrogen";

async function main() {
  const key = process.env.GEMINI_API_KEY;
  if (!key || key === "your_key_here") {
    console.log("NO_KEY: GEMINI_API_KEY missing/placeholder in .env.local");
    process.exit(2);
  }
  console.log(`key present (len=${key.length}), model=${MODEL}`);
  const ai = new GoogleGenAI({ apiKey: key });

  const t0 = Date.now();
  const interaction = await ai.interactions.create({
    model: MODEL,
    input: "Reply with exactly the word: OK",
    generation_config: { max_output_tokens: 64, thinking_level: "low" },
  });
  console.log(`plain call: ${Date.now() - t0}ms ->`, JSON.stringify(interaction.output_text));

  const t1 = Date.now();
  const structured = await ai.interactions.create({
    model: MODEL,
    input: "Give me the boiling point of water in Celsius as JSON.",
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: {
        type: "object",
        properties: {
          substance: { type: "string" },
          boiling_celsius: { type: "number" },
        },
        required: ["substance", "boiling_celsius"],
      },
    },
    generation_config: { max_output_tokens: 256, thinking_level: "low" },
  });
  console.log(`structured call: ${Date.now() - t1}ms ->`, structured.output_text);
  console.log("SMOKE OK");
}

main().catch((err) => {
  console.error("SMOKE FAILED:", err instanceof Error ? err.message : err);
  process.exit(1);
});
