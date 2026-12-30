import { RepCounter, type RepSpec } from '../engine/repCounter';
import type { Exercise } from '../engine/types';
import { elbowAngle, NearSide, type Joint } from '../pose/body';
import { lineFaults, measureLine, sideTorso, type LineMeasure } from './horizontal';

const JOINTS: Joint[] = ['shoulder', 'elbow', 'wrist', 'hip', 'knee', 'ankle'];

export interface PushUpMeasure extends LineMeasure {
  elbow: number;
  /** Shoulder height above the hand, in torso lengths. */
  support: number;
}

export const pushUpSpec: RepSpec<PushUpMeasure> = {
  createMeasure() {
    const near = new NearSide(JOINTS);
    return (body) => {
      const side = near.pick(body);
      if (!body.sees(side, JOINTS)) return null;
      const s = body.side(side);
      return {
        ...measureLine(s),
        elbow: elbowAngle(s),
        support: (s.wrist.y - s.shoulder.y) / sideTorso(s),
      };
    };
  },
  posture(m) {
    if (m.torsoIncline > 55 || m.support < 0.05) return 'Get into a push-up position';
    return null;
  },
  isStart: (m) => m.elbow >= 140,
  isAttempt: (m) => m.elbow < 128,
  isEnd: (m) => m.elbow <= 112,
  isReturning: (m) => m.elbow > 122,
  faults: lineFaults,
  shortfall: () => 'Go lower. Bend your elbows to 90°',
  incompleteReturn: 'Straighten your arms fully at the top',
  startCue: 'Straighten your arms to start',
  goCue: 'Lower your chest',
  returnCue: 'Push up',
  minRepMs: 500,
};

export const pushUp: Exercise = {
  id: 'push-up',
  name: 'Push-ups',
  kind: 'reps',
  plane: 'side',
  camera: 'Any angle works; from the side or diagonally is best. Head to feet in frame',
  rules: ['Elbows bend to about 90°', 'Arms straight at the top', 'Straight line from shoulders to ankles'],
  createTracker: () => new RepCounter(pushUpSpec),
};
