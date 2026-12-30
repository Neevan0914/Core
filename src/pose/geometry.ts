export interface Point {
  x: number;
  y: number;
  /** Distance from the camera. Omitted means flat. */
  z?: number;
}

const DEG = 180 / Math.PI;

const minus = (a: Point, b: Point) => ({ x: a.x - b.x, y: a.y - b.y, z: (a.z ?? 0) - (b.z ?? 0) });
const dot = (u: Required<Point>, v: Required<Point>) => u.x * v.x + u.y * v.y + u.z * v.z;

export const dist = (a: Point, b: Point) => {
  const d = minus(a, b);
  return Math.hypot(d.x, d.y, d.z);
};

/** Distance ignoring height. */
export const span = (a: Point, b: Point) => {
  const d = minus(a, b);
  return Math.hypot(d.x, d.z);
};

export const mid = (a: Point, b: Point): Point => ({
  x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: ((a.z ?? 0) + (b.z ?? 0)) / 2,
});

/** Interior angle at `b`, 0..180 degrees. */
export function angle(a: Point, b: Point, c: Point): number {
  const u = minus(a, b);
  const v = minus(c, b);
  const lengths = Math.sqrt(dot(u, u) * dot(v, v)) || 1e-9;
  return Math.acos(Math.min(1, Math.max(-1, dot(u, v) / lengths))) * DEG;
}

/** Angle of segment a→b away from horizontal, 0 (level) to 90 (vertical). */
export const incline = (a: Point, b: Point) =>
  Math.atan2(Math.abs(b.y - a.y), span(a, b)) * DEG;

/**
 * How far the line a-b-c bends at `b`, in degrees, for a roughly horizontal body.
 * Positive when `b` hangs below the straight line a-c, negative when it is above.
 */
export function sag(a: Point, b: Point, c: Point): number {
  const bend = 180 - angle(a, b, c);
  const line = minus(c, a);
  const t = dot(minus(b, a), line) / (dot(line, line) || 1e-9);
  const lineY = a.y + (c.y - a.y) * t;
  return b.y >= lineY ? bend : -bend;
}
