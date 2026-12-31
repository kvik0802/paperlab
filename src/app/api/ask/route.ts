import { askLab, hasGeminiKey } from "@/lib/gemini";
import { ManifestSchema, type Params } from "@/lib/types";
import { z } from "zod";

const AskRequestSchema = z.object({
  title: z.string().min(1).max(500),
  manifest: ManifestSchema,
  currentParams: z.record(z.string(), z.number()).default({}),
  question: z.string().min(1).max(1000),
});

/**
 * POST /api/ask — "Ask this lab".
 * Gemini chooses counterfactual control values; the client then re-runs
 * the (already verified) simulator locally. The answer is computed.
 */
export async function POST(request: Request) {
  if (!hasGeminiKey()) {
    return Response.json(
      { error: "No Gemini API key configured on the server (add GEMINI_API_KEY to .env.local)." },
      { status: 503 },
    );
  }

  const parsed = AskRequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }

  const { title, manifest, currentParams, question } = parsed.data;
  try {
    const result = await askLab({
      extractionTitle: title,
      manifest,
      currentParams: currentParams as Params,
      question,
    });
    return Response.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return Response.json({ error: message }, { status: 502 });
  }
}
