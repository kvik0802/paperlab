"use client";

import { useCallback, useEffect, useRef, useState } from "react";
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
  // Sandbox signals readiness via postMessage after registering its
  // listener. Runs issued before that must wait, not be lost (the
  // first-load race caused 4s timeouts + error banners).
  const readyRef = useRef(false);
  const waitersRef = useRef<Array<() => void>>([]);
  const pingIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  // Remount epoch: a wedged iframe is replaced wholesale (new key)
  // rather than fighting srcdoc mutation races with React.
  const [epoch, setEpoch] = useState(0);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const data = event.data as {
        type?: string;
        id?: number;
        ok?: boolean;
        out?: unknown;
        error?: string;
      };
      if (data && data.type === "paperlab-ready") {
        readyRef.current = true;
        if (pingIntervalRef.current) {
          clearInterval(pingIntervalRef.current);
          pingIntervalRef.current = null;
        }
        waitersRef.current.splice(0).forEach((resolve) => resolve());
        return;
      }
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

  const run = useCallback(async (code: string, params: Params): Promise<SimulateOutput> => {
    const iframe = iframeRef.current;
    if (!iframe?.contentWindow) {
      throw new Error("Simulator frame not ready yet — try again in a moment.");
    }
    if (!readyRef.current) {
      // The sandbox's one-shot ready message can fire before our
      // listener attaches (lost forever). Ping until it answers —
      // its listener replies paperlab-ready to every ping.
      const ping = () =>
        iframe.contentWindow?.postMessage({ type: "paperlab-ping" }, "*");
      ping();
      pingIntervalRef.current = setInterval(ping, 250);
      await new Promise<void>((resolve) => {
        waitersRef.current.push(resolve);
        setTimeout(() => {
          if (pingIntervalRef.current) {
            clearInterval(pingIntervalRef.current);
            pingIntervalRef.current = null;
          }
          resolve(); // proceed anyway as a fallback
        }, 3000);
      });
    }
    const id = ++counterRef.current;
    return new Promise<SimulateOutput>((resolve, reject) => {
      const timer = setTimeout(() => {
        if (pendingRef.current.delete(id)) {
          // Remount the frame so a wedged loop cannot poison later runs.
          readyRef.current = false;
          setEpoch((e) => e + 1);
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
      key={epoch}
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
  if (data.type === 'paperlab-ping') {
    window.parent.postMessage({ type: 'paperlab-ready' }, '*');
    return;
  }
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
window.parent.postMessage({ type: 'paperlab-ready' }, '*');
<\/script></body></html>`;
