"use client";

import { useCallback, useEffect, useRef } from "react";
import type { Params, SimulateOutput } from "@/lib/types";
import { normalizeOutput } from "@/lib/simulate-client";

interface Pending {
  resolve: (out: SimulateOutput) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

const RUN_TIMEOUT_MS = 4000;

/**
 * Executes generated simulator code inside a sandboxed iframe
 * (sandbox="allow-scripts", opaque origin — no access to this page,
 * no network, no storage). The parent only ever receives plain numbers.
 */
export function useSimulator() {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const pendingRef = useRef(new Map<number, Pending>());
  const counterRef = useRef(0);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const data = event.data as {
        type?: string;
        id?: number;
        ok?: boolean;
        out?: unknown;
        error?: string;
      };
      if (!data || data.type !== "paperlab-result" || typeof data.id !== "number") return;
      const pending = pendingRef.current.get(data.id);
      if (!pending) return;
      pendingRef.current.delete(data.id);
      clearTimeout(pending.timer);
      if (data.ok) {
        try {
          pending.resolve(normalizeOutput(data.out));
        } catch (err) {
          pending.reject(err instanceof Error ? err : new Error(String(err)));
        }
      } else {
        pending.reject(new Error(data.error ?? "Simulator error"));
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  const run = useCallback((code: string, params: Params): Promise<SimulateOutput> => {
    const iframe = iframeRef.current;
    if (!iframe?.contentWindow) {
      return Promise.reject(new Error("Simulator frame not ready yet — try again in a moment."));
    }
    const id = ++counterRef.current;
    return new Promise<SimulateOutput>((resolve, reject) => {
      const timer = setTimeout(() => {
        if (pendingRef.current.delete(id)) {
          // Reload the frame so a wedged loop cannot poison later runs.
          const src = iframe.srcdoc;
          iframe.srcdoc = "";
          requestAnimationFrame(() => {
            iframe.srcdoc = src;
          });
          reject(new Error("Simulator timed out (possible infinite loop)."));
        }
      }, RUN_TIMEOUT_MS);
      pendingRef.current.set(id, { resolve, reject, timer });
      iframe.contentWindow!.postMessage(
        { type: "paperlab-run", id, code, params },
        "*",
      );
    });
  }, []);

  const frame = (
    <iframe
      ref={iframeRef}
      title="PaperLab simulator sandbox"
      aria-hidden="true"
      tabIndex={-1}
      sandbox="allow-scripts"
      style={{ position: "absolute", width: 1, height: 1, opacity: 0, pointerEvents: "none" }}
      srcDoc={SANDBOX_HTML}
    />
  );

  return { run, frame };
}

const SANDBOX_HTML = `<!doctype html><html><head><meta charset="utf-8"></head><body><script>
window.addEventListener('message', function (event) {
  var data = event.data || {};
  if (data.type !== 'paperlab-run') return;
  var id = data.id;
  try {
    var fn = new Function('params', '"use strict";\\n' + data.code + '\\n;return simulate(params);');
    var out = fn(data.params || {});
    // JSON round-trip strips anything non-serializable / functions.
    out = JSON.parse(JSON.stringify(out));
    window.parent.postMessage({ type: 'paperlab-result', id: id, ok: true, out: out }, '*');
  } catch (err) {
    window.parent.postMessage({ type: 'paperlab-result', id: id, ok: false, error: String((err && err.message) || err) }, '*');
  }
});
<\/script></body></html>`;
