"use client";

import { useMemo } from "react";

/**
 * Large-network visualization: each layer as a grid of unit cells,
 * cell brightness = activation at the current playhead frame for a
 * fixed probe input. Scales from MLPs (64→48→32→10) to bigger nets
 * where a node/edge graph would be unreadable.
 */
export function LayersViz({
  layers,
  frames,
  playFrac = 1,
}: {
  layers: number[];
  frames?: number[][] | undefined;
  playFrac?: number;
}) {
  const frameIdx =
    frames && frames.length > 0
      ? Math.max(0, Math.min(frames.length - 1, Math.round(playFrac * (frames.length - 1))))
      : -1;
  const acts = frameIdx >= 0 ? frames![frameIdx] : undefined;

  const offsets = useMemo(() => {
    const offs: number[] = [];
    let acc = 0;
    for (const n of layers) {
      offs.push(acc);
      acc += n;
    }
    return offs;
  }, [layers]);

  const layerName = (i: number) =>
    i === 0
      ? "Input"
      : i === layers.length - 1
        ? "Output"
        : `Hidden ${i}`;

  return (
    <div className="overflow-x-auto py-2">
      <div className="flex min-w-fit items-start justify-center gap-6 px-2">
        {layers.map((count, li) => {
          const cols = count <= 16 ? 1 : Math.ceil(Math.sqrt(count));
          const cell = count <= 16 ? 22 : count <= 64 ? 15 : 10;
          return (
            <div key={li} className="flex flex-col items-center gap-2">
              <div
                className="grid gap-[3px]"
                style={{
                  gridTemplateColumns: `repeat(${cols}, ${cell}px)`,
                  width: cols * cell + (cols - 1) * 3,
                }}
                role="img"
                aria-label={`${layerName(li)} layer, ${count} units`}
              >
                {Array.from({ length: count }, (_, u) => {
                  const raw = acts?.[offsets[li] + u];
                  const v =
                    typeof raw === "number" && Number.isFinite(raw)
                      ? Math.max(0, Math.min(1, raw))
                      : 0;
                  return (
                    <div
                      key={u}
                      className="rounded-[3px]"
                      style={{
                        width: cell,
                        height: cell,
                        backgroundColor:
                          acts === undefined
                            ? "rgba(45,212,191,0.3)"
                            : `rgba(45,212,191,${(0.08 + 0.92 * v).toFixed(2)})`,
                        boxShadow: v > 0.85 ? "0 0 6px rgba(245,158,11,0.55)" : undefined,
                        outline: v > 0.85 ? "1px solid rgba(245,158,11,0.8)" : undefined,
                      }}
                      title={`${layerName(li)} unit ${u + 1}: ${acts ? v.toFixed(2) : "—"}`}
                    />
                  );
                })}
              </div>
              <div className="text-center text-[11px] leading-tight text-zinc-400">
                <div className="font-medium text-zinc-300">{layerName(li)}</div>
                <div>{count} units</div>
              </div>
            </div>
          );
        })}
      </div>
      <p className="mt-2 text-center text-[11px] text-zinc-500">
        Fixed probe input; brightness = activation at the current step (brighter = stronger).
        Scrub or press Animate to watch representations form.
      </p>
    </div>
  );
}
