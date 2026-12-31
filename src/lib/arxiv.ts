/** Extract a bare arXiv id (e.g. "1706.03762v5" -> "1706.03762") from user input. */
export function parseArxivId(input: string): string | null {
  const trimmed = input.trim();
  // New-style ids anywhere in the string (bare id, abs/pdf URL, "arXiv:...")
  const m = trimmed.match(/(\d{4}\.\d{4,5})(?:v\d+)?/);
  if (m) return m[1];
  // Old-style ids like cs/0501001 or math.GT/0309136
  const old = trimmed.match(/([a-z\-]+(?:\.[A-Z]{2})?\/\d{7})(?:v\d+)?/i);
  if (old) return old[1];
  return null;
}

export function arxivLabId(arxivId: string): string {
  return `arxiv-${arxivId.replace(/[^a-zA-Z0-9]+/g, "-")}`;
}

const MAX_PDF_BYTES = 20 * 1024 * 1024;

/** Downloads a paper PDF from arXiv. Returns base64 (PDFs go to Gemini as document data). */
export async function fetchArxivPdfBase64(arxivId: string): Promise<string> {
  const url = `https://arxiv.org/pdf/${arxivId}.pdf`;
  const res = await fetch(url, {
    headers: { "User-Agent": "PaperLab/0.1 (education hackathon demo)" },
    redirect: "follow",
  });
  if (!res.ok) {
    throw new Error(
      res.status === 404
        ? `arXiv paper "${arxivId}" not found. Check the id and try again.`
        : `Could not download the paper (HTTP ${res.status}).`,
    );
  }
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > MAX_PDF_BYTES) {
    throw new Error("That PDF is larger than 20 MB. Try a shorter paper or upload an excerpt.");
  }
  // arXiv sometimes serves an HTML error page with 200 — verify magic bytes.
  const head = buf.subarray(0, 5).toString("utf8");
  if (!head.startsWith("%PDF-")) {
    throw new Error("arXiv did not return a PDF for that id. Check the id and try again.");
  }
  return buf.toString("base64");
}
