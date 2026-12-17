/**
 * The d20 view of the numbers. Internally aim and defense move in 5% steps, so every 5 points
 * is one point on the die: attack bonus = (aim - 50) / 5 and AC = 10 + defense / 5.
 */
export const toHitBonus = (aim: number): number => Math.round((aim - 50) / 5);
export const armorClass = (defense: number): number => Math.max(1, 10 + Math.round(defense / 5));
export const fmtBonus = (n: number): string => (n >= 0 ? `+${n}` : `−${Math.abs(n)}`);

/** Rewrites "+10 aim" as "+2 to hit" and "+5 defense" as "+1 AC" in rules text. */
export function d20Text(s: string): string {
  return s
    .replace(/([+\-−])\s?(\d+) aim\b/g, (_, sign: string, n: string) => `${sign === '+' ? '+' : '−'}${Math.max(1, Math.round(Number(n) / 5))} to hit`)
    .replace(/([+\-−])\s?(\d+) defense\b/g, (_, sign: string, n: string) => `${sign === '+' ? '+' : '−'}${Math.max(1, Math.round(Number(n) / 5))} AC`);
}
