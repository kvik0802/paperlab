import { connection } from "next/server";
import { listLabs } from "@/lib/store";

/** GET /api/labs — lightweight lab summaries for the gallery. */
export async function GET() {
  await connection();
  const labs = listLabs().map((lab) => ({
    id: lab.id,
    title: lab.extraction.title,
    authors: lab.extraction.authors,
    year: lab.extraction.year,
    focusArea: lab.extraction.focusArea,
    sourceType: lab.sourceType,
    arxivId: lab.arxivId ?? null,
    passed: lab.verification?.passedCount ?? 0,
    total: lab.verification?.total ?? 0,
    controls: lab.manifest.controls.length,
    createdAt: lab.createdAt,
  }));
  return Response.json({ labs });
}
