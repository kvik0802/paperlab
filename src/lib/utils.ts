import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatNumber(n: number, digits = 3): string {
  if (!Number.isFinite(n)) return "—";
  if (n === 0) return "0";
  const abs = Math.abs(n);
  if (abs >= 10000 || abs < 0.01) return n.toExponential(2);
  const text = Number(n.toPrecision(digits)).toString();
  return text;
}

export function pctError(a: number, b: number): number {
  if (b === 0) return a === 0 ? 0 : 100;
  return (Math.abs(a - b) / Math.abs(b)) * 100;
}
