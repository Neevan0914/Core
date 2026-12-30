import { HoldTimer, type HoldSpec } from '../engine/holdTimer';
import type { Exercise, Fault } from '../engine/types';
import { elbowAngle, NearSide, type Joint, type Side } from '../pose/body';
import { incline, span, type Point } from '../pose/geometry';
import { lineFaults, measureLine, sideTorso } from './horizontal';

const JOINTS: Joint[] = ['shoulder', 'elbow', 'wrist', 'hip', 'knee', 'ankle'];

/** Upper arm angle from horizontal when resting on the forearms. */
const MIN_UPPER_ARM = 55;

/** The joint carrying the weight: the elbow with the forearm down, otherwise the hand. */
export function supportPoint(s: Side, torso: number): Point {
  return s.wrist.y - s.elbow.y < 0.25 * torso ? s.elbow : s.wrist;
}

export const plankSpec: HoldSpec = {
  createCheck() {
    const near = new NearSide(JOINTS);
    return (body) => {
      const side = near.pick(body);
      if (!body.sees(side, JOINTS)) return null;
      const s = body.side(side);
      const torso = sideTorso(s);
      const support = supportPoint(s, torso);
      const line = measureLine(s);

      if (line.torsoIncline > 50 || support.y - s.shoulder.y < 0.2 * torso) {
        return [{ id: 'position', cue: 'Get into a plank, on your forearms or hands' }];
      }

      const faults: Fault[] = lineFaults(line);
      if (span(support, s.shoulder) > 0.6 * torso) {
        faults.push({ id: 'stack', cue: 'Bring your shoulders over your arms' });
      }
      // At the bottom of a push-up the forearm can look flat from some angles, but
      // the upper arm slants; on the forearms it stands upright.
      const flat = s.wrist.y - s.elbow.y < 0.15 * torso;
      const onForearms = flat || (support === s.elbow && incline(s.shoulder, s.elbow) > MIN_UPPER_ARM);
      if (!onForearms && elbowAngle(s) < 135) {
        faults.push({ id: 'arms', cue: 'Straighten your arms, or drop to your forearms' });
      }
      return faults;
    };
  },
};

export const plank: Exercise = {
  id: 'plank',
  name: 'Plank',
  kind: 'hold',
  plane: 'side',
  camera: 'Any angle works; from the side or diagonally is best. Head to feet in frame',
  rules: ['Straight line from shoulders to ankles', 'Shoulders over elbows or hands', 'Legs straight, arms straight or on forearms'],
  createTracker: () => new HoldTimer(plankSpec),
};
