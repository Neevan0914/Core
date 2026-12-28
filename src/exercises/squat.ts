import { RepCounter, type RepSpec } from '../engine/repCounter';
import type { Exercise, Fault } from '../engine/types';
import { type Body, kneeAngle, NearSide, type Joint } from '../pose/body';
import { incline } from '../pose/geometry';
import { FloorTracker } from './floor';
import { SIDE_ON_MAX_OPENNESS, sideTorso } from './horizontal';

const JOINTS: Joint[] = ['shoulder', 'hip', 'knee', 'ankle', 'toe'];

export interface SquatMeasure {
  knee: number;
  /** Thigh angle above horizontal: about 90 standing, 0 at parallel, negative below it. */
  thigh: number;
  /** Forward lean of the torso from vertical. */
  lean: number;
  /** Steepening of the heel-to-toe line compared with standing: heels coming up. */
  heelLift: number;
  /** Height of the feet above the floor, in torso lengths. */
  air: number;
  openness: number;
  upright: boolean;
}

const MAX_LEAN = 55;
const MAX_HEEL_LIFT = 25;
const AIRBORNE = 0.12;
const GROUNDED = 0.06;

const isStanding = (m: Pick<SquatMeasure, 'knee' | 'thigh'>) => m.knee >= 158 && m.thigh >= 72;

function createMeasure() {
  const near = new NearSide(JOINTS);
  const floor = new FloorTracker();
  let flatFoot: number | null = null;

  return (body: Body, t: number): SquatMeasure | null => {
    const side = near.pick(body);
    if (!body.sees(side, JOINTS)) return null;
    const s = body.side(side);
    const knee = kneeAngle(s);
    const thigh = incline(s.hip, s.knee) * (s.hip.y <= s.knee.y ? 1 : -1);
    const air = floor.update(s, sideTorso(s), t);

    // Heel above toe is positive. Standing sets the baseline, since camera
    // height tilts even a flat foot.
    const pitch = incline(s.heel, s.toe) * (s.heel.y <= s.toe.y ? 1 : -1);
    if (isStanding({ knee, thigh }) && air < GROUNDED) {
      flatFoot = flatFoot === null ? pitch : flatFoot + (pitch - flatFoot) * 0.1;
    }

    return {
      knee, thigh, air,
      lean: 90 - incline(s.shoulder, s.hip),
      heelLift: flatFoot === null ? 0 : pitch - flatFoot,
      openness: body.openness,
      upright: s.shoulder.y < s.hip.y && s.hip.y < s.ankle.y,
    };
  };
}

const leanFault = (m: SquatMeasure): Fault[] =>
  m.lean > MAX_LEAN ? [{ id: 'lean', cue: 'Keep your chest up' }] : [];

export const squatSpec: RepSpec<SquatMeasure> = {
  createMeasure,
  posture(m) {
    if (!m.upright) return 'Stand up, side-on to the camera';
    if (m.openness > SIDE_ON_MAX_OPENNESS) return 'Turn side-on to the camera';
    return null;
  },
  isStart: isStanding,
  isAttempt: (m) => m.thigh < 58,
  isEnd: (m) => m.thigh <= 18,
  isReturning: (m) => m.thigh > 38,
  faults(m) {
    const faults = leanFault(m);
    if (m.heelLift > MAX_HEEL_LIFT) faults.push({ id: 'heels', cue: 'Keep your heels down' });
    return faults;
  },
  shortfall: () => 'Go deeper. Get your thighs level with the floor',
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
  camera: 'Camera at hip height, side-on, head to feet in frame',
  rules: ['Thighs level with the floor', 'Chest up, heels down', 'Stand tall between reps'],
  createTracker: () => new RepCounter(squatSpec),
};

export const jumpSquat: Exercise = {
  id: 'jump-squat',
  name: 'Jump squats',
  kind: 'reps',
  camera: 'Side-on, with space above your head for the jump',
  rules: ['Thighs level with the floor', 'Chest up', 'Both feet leave the floor'],
  createTracker: () => new RepCounter(jumpSquatSpec),
};
