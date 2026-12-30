import { RepCounter, type RepSpec } from '../engine/repCounter';
import type { Exercise, Fault } from '../engine/types';
import { type Body, kneeAngle, NearSide, type Joint } from '../pose/body';
import { incline } from '../pose/geometry';
import { FloorTracker } from './floor';
import { sideTorso } from './horizontal';

const JOINTS: Joint[] = ['shoulder', 'hip', 'knee', 'ankle'];

export interface SquatMeasure {
  knee: number;
  /** Thigh angle above horizontal: about 90 standing, 0 at parallel, negative below it. */
  thigh: number;
  /** Forward lean of the torso, compared with how the user looks standing. */
  lean: number;
  /** Steepening of the heel-to-toe line compared with standing: heels coming up. */
  heelLift: number;
  /** Height of the body off the floor, in torso lengths. */
  air: number;
  upright: boolean;
}

const MAX_LEAN = 60;
const MAX_HEEL_LIFT = 35;
const AIRBORNE = 0.12;
const GROUNDED = 0.06;

const isStanding = (m: Pick<SquatMeasure, 'knee' | 'thigh'>) => m.knee >= 143 && m.thigh >= 64;

function createMeasure() {
  const near = new NearSide(JOINTS);
  const floor = { left: new FloorTracker(), right: new FloorTracker() };
  let flatFoot: number | null = null;
  let standingLean: number | null = null;
  let standingHip: number | null = null;
  const settle = (old: number | null, now: number) => (old === null ? now : old + (now - old) * 0.1);

  return (body: Body, t: number): SquatMeasure | null => {
    const side = near.pick(body);
    if (!body.sees(side, JOINTS)) return null;
    const s = body.side(side);
    const knee = kneeAngle(s);
    const thigh = incline(s.hip, s.knee) * (s.hip.y <= s.knee.y ? 1 : -1);
    const seen = body.picture[side];
    const scale = sideTorso(seen);
    // One foot's estimate often jumps about as people stand up, so a jump needs
    // both feet off the floor and the hips above their standing height.
    const feetUp = Math.min(
      floor.left.update(body.picture.left, scale, t),
      floor.right.update(body.picture.right, scale, t),
    );
    const hipsUp = standingHip === null ? 0 : (standingHip - seen.hip.y) / scale;
    const air = Math.min(feetUp, hipsUp);

    // Standing sets the baseline for both, since a camera that is low, high or
    // tilted makes even an upright torso and a flat foot look slanted.
    const lean = 90 - incline(s.shoulder, s.hip);
    const pitch = incline(s.heel, s.toe) * (s.heel.y <= s.toe.y ? 1 : -1);
    if (isStanding({ knee, thigh }) && air < GROUNDED) {
      flatFoot = settle(flatFoot, pitch);
      standingLean = settle(standingLean, lean);
      standingHip = settle(standingHip, seen.hip.y);
    }

    return {
      knee, thigh, air,
      lean: lean - Math.min(standingLean ?? 0, 30),
      // Feet are too small to judge in depth, so only when seen from the side.
      heelLift: flatFoot === null || body.openness > 0.45 || !body.sees(side, ['heel', 'toe']) ? 0 : pitch - flatFoot,
      upright: s.shoulder.y < s.hip.y && s.hip.y < s.ankle.y,
    };
  };
}

const leanFault = (m: SquatMeasure): Fault[] =>
  m.lean > MAX_LEAN ? [{ id: 'lean', cue: 'Keep your chest up' }] : [];

export const squatSpec: RepSpec<SquatMeasure> = {
  createMeasure,
  posture(m) {
    return m.upright ? null : 'Stand up to start';
  },
  isStart: isStanding,
  isAttempt: (m) => m.thigh < 52,
  isEnd: (m) => m.thigh <= 30,
  isReturning: (m) => m.thigh > 42,
  faults(m) {
    const faults = leanFault(m);
    if (m.heelLift > MAX_HEEL_LIFT) faults.push({ id: 'heels', cue: 'Keep your heels down' });
    return faults;
  },
  shortfall: () => 'Go deeper. Get your thighs close to level',
  incompleteReturn: 'Stand all the way up between reps',
  startCue: 'Stand tall to start',
  goCue: 'Squat down',
  returnCue: 'Stand up',
  minRepMs: 700,
};

export const jumpSquatSpec: RepSpec<SquatMeasure> = {
  ...squatSpec,
  // Heels naturally leave the floor at take-off, so only the torso is judged.
  faults: leanFault,
  incompleteReturn: 'Jump at the top of every rep',
  returnCue: 'Jump!',
  minRepMs: 500,
  jump: {
    // Legs extend at take-off; feet that seem to rise while bent mean the camera moved.
    isAirborne: (m) => m.air > AIRBORNE && m.knee > 130,
    isGrounded: (m) => m.air < GROUNDED,
    missingCue: 'Jump! Both feet have to leave the floor',
  },
};

export const squat: Exercise = {
  id: 'squat',
  name: 'Squats',
  kind: 'reps',
  plane: 'side',
  camera: 'Any angle works; from the side or diagonally is best. Head to feet in frame',
  rules: ['Thighs close to level with the floor', 'Chest up, heels down', 'Stand tall between reps'],
  createTracker: () => new RepCounter(squatSpec),
};

export const jumpSquat: Exercise = {
  id: 'jump-squat',
  name: 'Jump squats',
  kind: 'reps',
  plane: 'side',
  camera: 'Any angle works, with space above your head for the jump',
  rules: ['Thighs close to level with the floor', 'Chest up', 'Both feet leave the floor'],
  createTracker: () => new RepCounter(jumpSquatSpec),
};
