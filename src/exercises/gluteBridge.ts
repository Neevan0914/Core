import { HoldTimer, type HoldSpec } from '../engine/holdTimer';
import type { Exercise, Fault } from '../engine/types';
import { kneeAngle, NearSide, type Joint } from '../pose/body';
import { incline, sag } from '../pose/geometry';
import { sideTorso } from './horizontal';

const JOINTS: Joint[] = ['shoulder', 'hip', 'knee', 'ankle'];

export const gluteBridgeSpec: HoldSpec = {
  createCheck() {
    const near = new NearSide(JOINTS);
    return (body) => {
      const side = near.pick(body);
      if (!body.sees(side, JOINTS)) return null;
      const s = body.side(side);
      const torso = sideTorso(s);
      const knee = kneeAngle(s);

      // On your back: shoulders down at foot level, knees the highest point.
      const onBack =
        incline(s.shoulder, s.hip) < 65 &&
        Math.abs(s.shoulder.y - s.ankle.y) < 0.7 * torso &&
        s.knee.y < s.shoulder.y - 0.2 * torso;
      if (!onBack) return [{ id: 'position', cue: 'Lie on your back with your knees bent' }];

      const faults: Fault[] = [];
      const drop = sag(s.shoulder, s.hip, s.knee);
      if (drop > 30) faults.push({ id: 'drop', cue: 'Lift your hips and squeeze your glutes' });
      if (drop < -32) faults.push({ id: 'arch', cue: 'Lower your hips a little. Don’t arch your back' });
      if (knee > 130) faults.push({ id: 'feet-far', cue: 'Bring your feet closer to your hips' });
      if (knee < 40) faults.push({ id: 'feet-near', cue: 'Move your feet away from your hips' });
      return faults;
    };
  },
};

export const gluteBridge: Exercise = {
  id: 'glute-bridge',
  name: 'Glute bridge',
  kind: 'hold',
  plane: 'side',
  camera: 'Any angle works; from the side or diagonally is best. Head to feet in frame',
  rules: ['Hips level with shoulders and knees', 'Knees bent to about 90°', 'Shoulders stay on the floor'],
  createTracker: () => new HoldTimer(gluteBridgeSpec),
};
