import type { Side } from '../pose/body';

const WINDOW_MS = 1500;

/**
 * Estimates how far the feet are off the ground by comparing them with the
 * lowest they've been over the last moment. The window is short enough to
 * recover by itself when the user steps nearer to or further from the camera.
 */
export class FloorTracker {
  private history: { t: number; toe: number; ankle: number }[] = [];

  /** Height of both ankle and toe above the floor, in units of `scale`. */
  update(s: Side, scale: number, t: number): number {
    this.history = this.history.filter((h) => t - h.t <= WINDOW_MS);
    this.history.push({ t, toe: s.toe.y, ankle: s.ankle.y });
    const toeFloor = Math.max(...this.history.map((h) => h.toe));
    const ankleFloor = Math.max(...this.history.map((h) => h.ankle));
    // Both must rise: a lifted heel or a tapped toe is not a jump.
    return Math.min(toeFloor - s.toe.y, ankleFloor - s.ankle.y) / scale;
  }
}
