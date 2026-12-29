/** null means nothing was planned, which is not the same as 0%. */
export function percent(done: number, planned: number): number | null {
  if (planned === 0) return null;
  if (done === 0) return 0;
  return Math.max(1, Math.floor((done * 100) / planned));
}

export type Shade = 0 | 1 | 2 | 3 | 4;

/** Calendar colour (7.9). Uses the exact fraction, not the rounded percent. */
export function shade(done: number, planned: number): Shade {
  if (done === 0) return 0;
  if (done >= planned) return 4;
  if (done * 4 <= planned) return 1;
  if (done * 2 <= planned) return 2;
  return 3;
}
