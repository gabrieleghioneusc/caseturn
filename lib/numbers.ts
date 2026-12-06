import { close } from "./expr";

const SCALE: Record<string, number> = { k: 1e3, thousand: 1e3, m: 1e6, mm: 1e6, million: 1e6, b: 1e9, bn: 1e9, billion: 1e9 };

/**
 * Numbers mentioned in text: "$1.2M", "1,200", "15%", "3.5 million". A scale word is applied ("1.2M" -> 1200000).
 * Percentages come back as the number before the % sign.
 */
export function numbersIn(text: string): number[] {
  const out: number[] = [];
  const re = /(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?|\.\d+)\s*(k|mm|m|bn|b|thousand|million|billion)?\b/gi;
  for (const m of text.matchAll(re)) {
    const base = Number(m[1].replace(/,/g, ""));
    const scale = m[2] ? SCALE[m[2].toLowerCase()] : 1;
    if (Number.isFinite(base)) out.push(base * scale);
  }
  return out;
}

/** Small counting numbers and years are fine anywhere ("two exhibits", "in 2025"). */
function trivial(n: number) {
  return (Number.isInteger(n) && n >= 0 && n <= 10) || (Number.isInteger(n) && n >= 1990 && n <= 2040);
}

/**
 * Whether `n` matches one of the allowed values, allowing for the same quantity said at a different scale
 * ("1.2 million" vs an exhibit in $ millions holding 1.2) or as a percentage (0.15 vs 15%).
 */
export function supported(n: number, allowed: number[]) {
  return trivial(n) || allowed.some((a) => sameQuantity(n, a));
}

const SCALES = [1, 1e3, 1e6, 1e9, 1e-3, 1e-6, 1e-9, 100, 0.01];
/** Same number up to scale or sign: 2,080,000 and 2080 (in thousands), 0.15 and 15 (%). */
export function sameQuantity(n: number, a: number) {
  return SCALES.some((s) => close(Math.abs(n), Math.abs(a) * s));
}
