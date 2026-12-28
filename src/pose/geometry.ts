export interface Point {
  x: number;
  y: number;
}

const DEG = 180 / Math.PI;

export const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

export const mid = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

/** Interior angle at `b`, 0..180 degrees. */
export function angle(a: Point, b: Point, c: Point): number {
  const u = { x: a.x - b.x, y: a.y - b.y };
  const v = { x: c.x - b.x, y: c.y - b.y };
  return Math.abs(Math.atan2(u.x * v.y - u.y * v.x, u.x * v.x + u.y * v.y)) * DEG;
}

/** Angle of segment a→b away from horizontal, 0 (level) to 90 (vertical). */
export const incline = (a: Point, b: Point) =>
  Math.atan2(Math.abs(b.y - a.y), Math.abs(b.x - a.x)) * DEG;

/**
 * How far the line a-b-c bends at `b`, in degrees, for a roughly horizontal body.
 * Positive when `b` hangs below the straight line a-c, negative when it is above.
 */
export function sag(a: Point, b: Point, c: Point): number {
  const bend = 180 - angle(a, b, c);
  const t = Math.abs(c.x - a.x) < 1e-6 ? 0.5 : (b.x - a.x) / (c.x - a.x);
  const lineY = a.y + (c.y - a.y) * t;
  return b.y >= lineY ? bend : -bend;
}
