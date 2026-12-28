import { RepCounter, type RepSpec } from '../engine/repCounter';
import type { Exercise, Fault } from '../engine/types';
import { elbowAngle, type Joint } from '../pose/body';
import { angle, incline } from '../pose/geometry';

const JOINTS: Joint[] = ['shoulder', 'elbow', 'wrist', 'hip', 'ankle'];

export interface JackMeasure {
  /** Shoulder-to-wrist angle away from the torso: 0 by the side, 180 overhead. */
  leftArm: number;
  rightArm: number;
  /** The more bent of the two elbows. */
  elbow: number;
  /** Distance between the ankles, in torso lengths. */
  feet: number;
  openness: number;
  upright: boolean;
}

const FEET_WIDE = 0.85;
const FEET_TOGETHER = 0.65;
const ARMS_UP = 140;
const ARMS_DOWN = 45;

const low = (m: JackMeasure) => Math.min(m.leftArm, m.rightArm);
const high = (m: JackMeasure) => Math.max(m.leftArm, m.rightArm);

export const jumpingJackSpec: RepSpec<JackMeasure> = {
  createMeasure: () => (body) => {
    if (!body.sees('left', JOINTS) || !body.sees('right', JOINTS)) return null;
    const { left: l, right: r } = body;
    return {
      leftArm: angle(l.hip, l.shoulder, l.wrist),
      rightArm: angle(r.hip, r.shoulder, r.wrist),
      elbow: Math.min(elbowAngle(l), elbowAngle(r)),
      feet: Math.abs(l.ankle.x - r.ankle.x) / body.torso,
      openness: body.openness,
      upright: body.shoulders.y < body.hips.y && incline(body.shoulders, body.hips) > 60,
    };
  },
  posture(m) {
    if (!m.upright) return 'Stand up, facing the camera';
    if (m.openness < 0.4) return 'Turn to face the camera';
    return null;
  },
  isStart: (m) => high(m) <= ARMS_DOWN && m.feet <= FEET_TOGETHER,
  isAttempt: (m) => high(m) > 70 || m.feet > 0.85,
  isEnd: (m) => low(m) >= ARMS_UP && m.feet >= FEET_WIDE,
  isReturning: (m) => low(m) < 90,
  faults(m) {
    const faults: Fault[] = [];
    if (high(m) - low(m) > 50) faults.push({ id: 'uneven', cue: 'Raise both arms together' });
    // Clapping overhead naturally bends the elbows to about 95.
    if (low(m) >= ARMS_UP && m.elbow < 75) faults.push({ id: 'elbows', cue: 'Straighten your arms overhead' });
    return faults;
  },
  milestones(m) {
    const out: string[] = [];
    if (low(m) >= ARMS_UP) out.push('arms');
    if (m.feet >= FEET_WIDE) out.push('feet');
    return out;
  },
  shortfall(done) {
    if (done.has('arms') && done.has('feet')) return 'Move your arms and legs together';
    if (done.has('arms')) return 'Jump your feet wider';
    if (done.has('feet')) return 'Bring your arms all the way overhead';
    return 'Go bigger. Arms overhead, feet wide';
  },
  incompleteReturn: 'Bring your arms down and feet together every rep',
  startCue: 'Feet together, arms by your sides',
  goCue: 'Jump out, arms overhead',
  returnCue: 'Jump back in',
  minRepMs: 350,
};

export const jumpingJack: Exercise = {
  id: 'jumping-jack',
  name: 'Jumping jacks',
  kind: 'reps',
  camera: 'Face the camera, with space above your head for your hands',
  rules: ['Arms all the way overhead', 'Feet wide, then together', 'Arms and legs in time'],
  createTracker: () => new RepCounter(jumpingJackSpec),
};
