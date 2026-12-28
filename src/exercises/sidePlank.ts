import { HoldTimer, type HoldSpec } from '../engine/holdTimer';
import type { Exercise, Fault } from '../engine/types';
import { kneeAngle, type Joint, type SideName } from '../pose/body';
import { angle, incline, mid, sag } from '../pose/geometry';
import { supportPoint } from './plank';

const LOWER: Joint[] = ['shoulder', 'elbow', 'wrist', 'hip', 'knee', 'ankle'];
const UPPER: Joint[] = ['shoulder', 'hip', 'knee', 'ankle'];

export const sidePlankSpec: HoldSpec = {
  createCheck: () => (body) => {
    // y points down, so the supporting shoulder is the one with the larger y.
    const lower: SideName = body.left.shoulder.y > body.right.shoulder.y ? 'left' : 'right';
    const upper: SideName = lower === 'left' ? 'right' : 'left';
    if (!body.sees(lower, LOWER) || !body.sees(upper, UPPER)) return null;
    const lo = body.side(lower);
    const up = body.side(upper);
    const support = supportPoint(lo, body.torso);

    if (incline(body.shoulders, body.hips) > 50 || support.y - lo.shoulder.y < 0.2 * body.torso) {
      return [{ id: 'position', cue: 'Prop yourself up on one arm, chest facing the camera' }];
    }

    const faults: Fault[] = [];
    // Shoulders should be stacked: one above the other, square to the spine.
    const twist = Math.abs(90 - angle(up.shoulder, body.shoulders, body.hips));
    if (body.openness < 0.35 || twist > 35) {
      faults.push({ id: 'stack', cue: 'Open your chest. Stack your shoulders' });
    }
    if (Math.min(kneeAngle(lo), kneeAngle(up)) < 148) {
      faults.push({ id: 'knees', cue: 'Straighten your legs' });
    }
    const drop = sag(body.shoulders, body.hips, mid(lo.ankle, up.ankle));
    if (drop > 16) faults.push({ id: 'drop', cue: 'Hips are dropping. Lift them' });
    if (drop < -25) faults.push({ id: 'high', cue: 'Hips are too high. Lower them' });
    if (Math.abs(support.x - lo.shoulder.x) > 0.45 * body.torso) {
      faults.push({ id: 'support', cue: 'Put your arm directly under your shoulder' });
    }
    return faults;
  },
};

export const sidePlank: Exercise = {
  id: 'side-plank',
  name: 'Side plank',
  kind: 'hold',
  camera: 'Camera low, chest facing it, head to feet in frame',
  rules: ['Hips lifted in line with your body', 'Shoulders stacked over your arm', 'Legs straight'],
  createTracker: () => new HoldTimer(sidePlankSpec),
};
