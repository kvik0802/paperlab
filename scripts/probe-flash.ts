import { config } from "dotenv";
config({ path: ".env.local" });
config();
import { GoogleGenAI } from "@google/genai";

async function main() {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  const t0 = Date.now();
  const interaction = await ai.interactions.create({
    model: "gemini-3.5-flash-lite",
    input:
      "A simulation has controls beta (0.05..3, paper 1.2) and gamma (0.05..2, paper 0.5). Question: what if transmission halves and recovery doubles? Return JSON overrides.",
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: {
        type: "object",
        properties: {
          overrides: {
            type: "array",
            items: {
              type: "object",
              properties: { controlId: { type: "string" }, value: { type: "number" } },
              required: ["controlId", "value"],
            },
          },
          explanation: { type: "string" },
        },
        required: ["overrides", "explanation"],
      },
    },
    generation_config: { max_output_tokens: 2048, thinking_level: "low" },
  });
  console.log(`flash-lite structured: ${Date.now() - t0}ms`);
  console.log("output_text:", interaction.output_text);
  console.log("status:", interaction.status);
}

main().catch((err) => {
  console.error("PROBE FAILED", err instanceof Error ? err.message : err);
  process.exit(1);
});
