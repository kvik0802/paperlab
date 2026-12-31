import { connection } from "next/server";
import { hasGeminiKey, MODEL } from "@/lib/gemini";

/** GET /api/health — lets you verify your Gemini key setup at a glance. */
export async function GET() {
  await connection();
  return Response.json({
    ok: true,
    hasGeminiKey: hasGeminiKey(),
    model: MODEL,
    hint: hasGeminiKey()
      ? "Gemini is configured. Paste an arXiv link to generate a lab."
      : "Set GEMINI_API_KEY in .env.local (see .env.example), then restart `npm run dev`.",
  });
}
