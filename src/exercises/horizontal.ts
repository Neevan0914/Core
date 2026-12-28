import type { Side } from '../pose/body';
import { kneeAngle } from '../pose/body';
import { dist, incline, sag } from '../pose/geometry';
import type { Fault } from '../engine/types';

/** Shoulders wider than this (relative to the torso) means not side-on. */
export const SIDE_ON_MAX_OPENNESS = 0.55;

/**
 * Allowed bend at the hip before a straight body counts as sagging or piking.
 * Uneven because MediaPipe places the hip joint high: on real footage a straight
 * body measures 5 to 20 degrees piked.
 */
const MAX_SAG = 14;
const MAX_PIKE = 30;
const MIN_KNEE = 150;

export const sideTorso = (s: Side) => Math.max(dist(s.shoulder, s.hip), 1e-6);

export interface LineMeasure {
  /** Degrees of bend at the hip: positive sagging, negative piked. */
  hipSag: number;
  knee: number;
  torsoIncline: number;
}

export const measureLine = (s: Side): LineMeasure => ({
  hipSag: sag(s.shoulder, s.hip, s.ankle),
  knee: kneeAngle(s),
  torsoIncline: incline(s.shoulder, s.hip),
});

/** Shared by push-ups and planks: shoulders, hips, knees and ankles in one line. */
export function lineFaults(m: LineMeasure): Fault[] {
  const faults: Fault[] = [];
  // Bent knees also drag the shoulder-hip-ankle line about, so report them first.
  if (m.knee < MIN_KNEE) faults.push({ id: 'knees', cue: 'Straighten your legs' });
  if (m.hipSag > MAX_SAG) faults.push({ id: 'sag', cue: 'Hips are sagging. Brace and lift them' });
  if (m.hipSag < -MAX_PIKE) faults.push({ id: 'pike', cue: 'Hips are too high. Lower them' });
  return faults;
}
