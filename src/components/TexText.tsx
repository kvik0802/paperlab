"use client";

import { useMemo } from "react";
import katex from "katex";

/** Renders plain text with inline $...$ math via KaTeX. */
export function TexText({ text, className }: { text: string; className?: string }) {
  const parts = useMemo(() => {
    const segments = text.split(/(\$[^$\n]+\$)/g);
    return segments.map((seg, i) => {
      if (seg.startsWith("$") && seg.endsWith("$") && seg.length > 2) {
        const tex = seg.slice(1, -1);
        try {
          const html = katex.renderToString(tex, { throwOnError: false, displayMode: false });
          return <span key={i} dangerouslySetInnerHTML={{ __html: html }} />;
        } catch {
          return <span key={i}>{seg}</span>;
        }
      }
      return <span key={i}>{seg}</span>;
    });
  }, [text]);

  return <span className={className}>{parts}</span>;
}
