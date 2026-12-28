import { RepCounter, type RepSpec } from '../engine/repCounter';
import type { Exercise } from '../engine/types';
import { elbowAngle, NearSide, type Joint } from '../pose/body';
import { lineFaults, measureLine, SIDE_ON_MAX_OPENNESS, sideTorso, type LineMeasure } from './horizontal';

const JOINTS: Joint[] = ['shoulder', 'elbow', 'wrist', 'hip', 'knee', 'ankle'];

export interface PushUpMeasure extends LineMeasure {
  elbow: number;
  openness: number;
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
        openness: body.openness,
        support: (s.wrist.y - s.shoulder.y) / sideTorso(s),
      };
    };
  },
  posture(m) {
    if (m.torsoIncline > 45 || m.support < 0.05) return 'Get into a push-up position, side-on to the camera';
    if (m.openness > SIDE_ON_MAX_OPENNESS) return 'Turn side-on to the camera';
    return null;
  },
  isStart: (m) => m.elbow >= 152,
  isAttempt: (m) => m.elbow < 135,
  isEnd: (m) => m.elbow <= 100,
  isReturning: (m) => m.elbow > 118,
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
  camera: 'Camera low and side-on, head to feet in frame',
  rules: ['Elbows bend to 90°', 'Arms straight at the top', 'Straight line from shoulders to ankles'],
  createTracker: () => new RepCounter(pushUpSpec),
};
