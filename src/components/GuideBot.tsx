"use client";

import { cn } from "@/lib/utils";

export type BotMood = "idle" | "thinking" | "happy" | "warning";

/**
 * PaperLab's guide character: a small lab-robot who narrates what the
 * system is doing (pipeline stages, verification results, slider
 * exploration) via mood + speech bubble. Pure SVG/CSS — blinking eyes,
 * bobbing idle, waving arm when happy.
 */
export function GuideBot({
  mood = "idle",
  message,
  compact = false,
  className,
}: {
  mood?: BotMood;
  message: string;
  compact?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("flex items-start gap-3", className)}>
      <svg
        viewBox="0 0 120 124"
        className={cn("bot-bob shrink-0", compact ? "h-14 w-14" : "h-20 w-20")}
        role="img"
        aria-label="PaperLab guide robot"
      >
        {/* antenna */}
        <line x1="60" y1="18" x2="60" y2="30" stroke="#2dd4bf" strokeWidth="4" strokeLinecap="round" />
        <circle cx="60" cy="14" r="6" fill={mood === "thinking" ? "#f59e0b" : "#2dd4bf"} />
        {/* ears */}
        <rect x="18" y="52" width="8" height="16" rx="3" fill="#0f766e" />
        <rect x="94" y="52" width="8" height="16" rx="3" fill="#0f766e" />
        {/* head */}
        <rect x="26" y="30" width="68" height="48" rx="14" fill="#14b8a6" />
        <rect x="26" y="30" width="68" height="48" rx="14" fill="none" stroke="#0b3b36" strokeWidth="3" />
        {/* face screen */}
        <rect x="34" y="38" width="52" height="32" rx="10" fill="#062521" />
        {/* eyes by mood */}
        {mood === "happy" ? (
          <>
            <path d="M42 54 Q48 47 54 54" fill="none" stroke="#5eead4" strokeWidth="3.5" strokeLinecap="round" />
            <path d="M66 54 Q72 47 78 54" fill="none" stroke="#5eead4" strokeWidth="3.5" strokeLinecap="round" />
            <path d="M52 62 Q60 68 68 62" fill="none" stroke="#5eead4" strokeWidth="3.5" strokeLinecap="round" />
          </>
        ) : mood === "warning" ? (
          <>
            <line x1="42" y1="47" x2="54" y2="51" stroke="#fbbf24" strokeWidth="3" strokeLinecap="round" />
            <line x1="78" y1="47" x2="66" y2="51" stroke="#fbbf24" strokeWidth="3" strokeLinecap="round" />
            <circle cx="48" cy="56" r="3.2" fill="#fbbf24" />
            <circle cx="72" cy="56" r="3.2" fill="#fbbf24" />
            <path d="M52 65 Q56 62 60 65 Q64 68 68 65" fill="none" stroke="#fbbf24" strokeWidth="3" strokeLinecap="round" />
          </>
        ) : mood === "thinking" ? (
          <>
            <circle cx="51" cy="53" r="3.4" fill="#5eead4" />
            <circle cx="75" cy="53" r="3.4" fill="#5eead4" />
            <circle cx="60" cy="64" r="3" fill="#5eead4" />
          </>
        ) : (
          <>
            <g className="bot-blink">
              <circle cx="48" cy="53" r="3.6" fill="#5eead4" />
              <circle cx="72" cy="53" r="3.6" fill="#5eead4" />
            </g>
            <path d="M53 63 Q60 67 67 63" fill="none" stroke="#5eead4" strokeWidth="3.5" strokeLinecap="round" />
          </>
        )}
        {/* body / lab coat */}
        <path d="M38 82 L82 82 L90 118 L30 118 Z" fill="#e7e5e4" stroke="#0b3b36" strokeWidth="3" strokeLinejoin="round" />
        <path d="M52 82 L60 96 L68 82 L68 118 L52 118 Z" fill="#14b8a6" />
        {/* left arm */}
        <line x1="38" y1="90" x2="28" y2="104" stroke="#0f766e" strokeWidth="6" strokeLinecap="round" />
        {/* right arm + flask (waves when happy) */}
        <g className={mood === "happy" ? "bot-wave" : undefined}>
          <line x1="82" y1="90" x2="94" y2="80" stroke="#0f766e" strokeWidth="6" strokeLinecap="round" />
          <path d="M94 62 L100 74 L106 62 Z" fill="#f59e0b" stroke="#0b3b36" strokeWidth="2.5" strokeLinejoin="round" />
          <rect x="97" y="56" width="6" height="7" rx="1.5" fill="#f59e0b" stroke="#0b3b36" strokeWidth="2" />
          <circle cx="98" cy="70" r="1.6" fill="#fff7ed" opacity="0.9" />
          <circle cx="102" cy="67" r="1.2" fill="#fff7ed" opacity="0.8" />
        </g>
      </svg>

      <div className="relative min-w-0 pt-1">
        <div
          className={cn(
            "bot-bubble rounded-2xl border px-3.5 py-2.5 text-zinc-100 shadow-lg shadow-black/30",
            mood === "happy" && "border-teal-300/40 bg-teal-300/10",
            mood === "warning" && "border-amber-300/40 bg-amber-300/10",
            mood === "thinking" && "border-amber-300/30 bg-black/50",
            mood === "idle" && "border-white/12 bg-white/5",
          )}
        >
          <p className={cn("leading-relaxed", compact ? "text-xs" : "text-sm")}>{message}</p>
        </div>
        {/* bubble tail */}
        <div
          className={cn(
            "absolute left-[-5px] top-6 h-2.5 w-2.5 rotate-45 border-b border-l",
            mood === "happy" && "border-teal-300/40 bg-[#0d2420]",
            mood === "warning" && "border-amber-300/40 bg-[#241a08]",
            mood === "thinking" && "border-amber-300/30 bg-black/50",
            mood === "idle" && "border-white/12 bg-[#141815]",
          )}
          aria-hidden="true"
        />
      </div>
    </div>
  );
}
