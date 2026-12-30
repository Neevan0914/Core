import { Body, LANDMARK_INDEX, type Joint, type Landmark, type Pose, type SideName } from '../src/pose/body';
import type { Point } from '../src/pose/geometry';
import type { Exercise, Snapshot, Tracker, TrackerEvent } from '../src/engine/types';

const ASPECT = 16 / 9;
const RAD = Math.PI / 180;

/** Limb lengths in frame heights. */
const L = { torso: 0.26, upperArm: 0.15, forearm: 0.14, thigh: 0.22, shin: 0.21, foot: 0.08 };

type Joints = Record<Joint, Point>;

/** Walk from `p` by `length` at `deg` (0 = right, 90 = up). */
const go = (p: Point, deg: number, length: number): Point => ({
  x: p.x + Math.cos(deg * RAD) * length,
  y: p.y - Math.sin(deg * RAD) * length,
});

/** Degrees the camera is moved around the subject from the fixture's own view. */
let yaw = 0;
export function fromAngle<T>(degrees: number, run: () => T): T {
  yaw = degrees;
  try {
    return run();
  } finally {
    yaw = 0;
  }
}

export function makePose(left: Joints, right: Joints, hidden: Joint[] = []): Pose {
  const world = Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0 }));
  const centre = (left.hip.x + right.hip.x) / 2;
  const landmarks: Landmark[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0 }));
  const put = (name: SideName, joints: Joints) => {
    for (const [joint, p] of Object.entries(joints) as [Joint, Point][]) {
      const [dx, z] = [p.x - centre, p.z ?? 0];
      const [c, s] = [Math.cos(yaw * RAD), Math.sin(yaw * RAD)];
      const turned = { x: dx * c - z * s, y: p.y, z: dx * s + z * c };
      world[LANDMARK_INDEX[name][joint]] = turned;
      landmarks[LANDMARK_INDEX[name][joint]] = {
        x: (turned.x + ASPECT / 2) / ASPECT, y: p.y, visibility: hidden.includes(joint) ? 0.1 : 0.95,
      };
    }
  };
  put('left', left);
  put('right', right);
  return { image: landmarks, world };
}

/** Moves a side view's joints out to one side of the body, giving it real width. */
const widen = (j: Joints, dir: 1 | -1): Joints =>
  Object.fromEntries(Object.entries(j).map(([k, p]) => {
    const width = ['shoulder', 'elbow', 'wrist'].includes(k) ? 0.09 : 0.055;
    return [k, { ...p, z: dir * width }];
  })) as Joints;

const sideOn = (j: Joints, hidden?: Joint[]): Pose => makePose(widen(j, -1), widen(j, 1), hidden);

/** Side-on, facing right. Angles in degrees: thigh 90 = standing, 0 = parallel. */
export function squatPose(o: { thigh?: number; lean?: number; air?: number; heel?: number } = {}): Pose {
  const { thigh = 90, lean = (90 - thigh) * 0.45, air = 0, heel = 0 } = o;
  const ankle = { x: 0.9, y: 0.88 - air };
  const knee = go(ankle, 90 - (90 - thigh) * 0.3, L.shin);
  const hip = go(knee, 180 - thigh, L.thigh);
  const shoulder = go(hip, 90 - lean, L.torso);
  const elbow = go(shoulder, -80, L.upperArm);
  const toe = { x: ankle.x + 0.07, y: ankle.y + 0.03 };
  const joints: Joints = {
    ear: go(shoulder, 80, 0.08), shoulder, elbow, wrist: go(elbow, -70, L.forearm), hip, knee, ankle,
    heel: { x: ankle.x - 0.02, y: toe.y - Math.tan(heel * RAD) * 0.09 }, toe,
  };
  return sideOn(joints);
}

/** Hands and feet planted, head to the left. `bend` is the elbow angle, `hip` lowers (+) or raises (-) the hips. */
export function pushUpPose(o: { elbow?: number; hip?: number; hidden?: Joint[] } = {}): Pose {
  const { elbow: bend = 172, hip: hipDrop = 0 } = o;
  const wrist = { x: 0.5, y: 0.85 };
  const reach = Math.sqrt(L.upperArm ** 2 + L.forearm ** 2 - 2 * L.upperArm * L.forearm * Math.cos(bend * RAD));
  const shoulder = { x: 0.5, y: wrist.y - reach };
  const forearmTilt = Math.acos((L.forearm ** 2 + reach ** 2 - L.upperArm ** 2) / (2 * L.forearm * reach)) / RAD;
  return sideOn(proneJoints(shoulder, go(wrist, 90 - forearmTilt, L.forearm), wrist, hipDrop), o.hidden);
}

function proneJoints(shoulder: Point, elbow: Point, wrist: Point, hipDrop: number, kneeDrop = 0): Joints {
  const length = L.torso + L.thigh + L.shin;
  const ankleY = 0.82;
  const run = Math.sqrt(length ** 2 - (ankleY - shoulder.y) ** 2);
  const at = (f: number, drop: number): Point => ({
    x: shoulder.x + run * f, y: shoulder.y + (ankleY - shoulder.y) * f + drop,
  });
  const ankle = at(1, 0);
  return {
    ear: { x: shoulder.x - 0.08, y: shoulder.y - 0.01 }, shoulder, elbow, wrist,
    hip: at(L.torso / length, hipDrop),
    knee: at((L.torso + L.thigh) / length, hipDrop / 2 + kneeDrop),
    ankle, heel: { x: ankle.x + 0.02, y: ankle.y - 0.02 }, toe: { x: ankle.x + 0.01, y: ankle.y + 0.05 },
  };
}

export function plankPose(o: { hip?: number; knee?: number; reach?: number } = {}): Pose {
  const elbow = { x: 0.5 - (o.reach ?? 0), y: 0.85 };
  const shoulder = { x: 0.5, y: 0.85 - L.upperArm };
  return sideOn(proneJoints(shoulder, elbow, { x: elbow.x - L.forearm, y: 0.86 }, o.hip ?? 0, o.knee ?? 0));
}

/** Chest to camera, propped on the right arm, head to the left. */
export function sidePlankPose(o: { hip?: number; twist?: boolean } = {}): Pose {
  const width = o.twist ? 0.02 : 0.09;
  const depth = o.twist ? 0.085 : 0;
  const at = (x: number, y: number, w = width): [Point, Point] => [{ x, y: y - w, z: -depth }, { x, y: y + w, z: depth }];
  const [us, ls] = at(0.5, 0.6);
  const [uh, lh] = at(0.75, 0.68 + (o.hip ?? 0), o.twist ? 0.01 : 0.05);
  const [uk, lk] = at(0.96, 0.745 + (o.hip ?? 0) / 2, 0.03);
  const [ua, la] = at(1.17, 0.81, 0.025);
  const foot = (a: Point) => ({ heel: { x: a.x + 0.02, y: a.y }, toe: { x: a.x + 0.03, y: a.y - 0.03 } });
  const elbow = { x: 0.5, y: ls.y + L.upperArm };
  const lower: Joints = {
    ear: { x: 0.4, y: 0.58 }, shoulder: ls, elbow, wrist: { x: 0.4, y: elbow.y + 0.01 }, hip: lh, knee: lk, ankle: la, ...foot(la),
  };
  const upper: Joints = {
    ear: { x: 0.4, y: 0.54 }, shoulder: us, elbow: { x: 0.5, y: us.y - 0.15 }, wrist: { x: 0.5, y: us.y - 0.29 }, hip: uh, knee: uk, ankle: ua, ...foot(ua),
  };
  return makePose(upper, lower);
}

/** On the back, head to the left. `hip` lowers (+) or raises (-) the hips from a straight line. */
export function bridgePose(o: { hip?: number; ankleX?: number } = {}): Pose {
  const shoulder = { x: 0.5, y: 0.84 };
  const knee = { x: 0.93, y: 0.63 };
  const f = L.torso / (L.torso + L.thigh);
  const hip = { x: shoulder.x + 0.43 * f, y: shoulder.y - 0.21 * f + (o.hip ?? 0) };
  const ankle = { x: o.ankleX ?? 0.95, y: 0.84 };
  return sideOn({
    ear: { x: 0.42, y: 0.83 }, shoulder, elbow: { x: 0.62, y: 0.87 }, wrist: { x: 0.74, y: 0.87 }, hip, knee, ankle,
    heel: { x: ankle.x - 0.02, y: 0.87 }, toe: { x: ankle.x + 0.07, y: 0.87 },
  });
}

/** Facing the camera. `arms` in degrees from the side of the body, `feet` as ankle spread in torso lengths. */
export function jackPose(o: { left?: number; right?: number; arms?: number; feet?: number; elbow?: number } = {}): Pose {
  const { arms = 12, feet = 0.35, elbow = 175 } = o;
  const one = (dir: 1 | -1, arm: number): Joints => {
    const shoulder = { x: 0.9 + dir * 0.09, y: 0.35 };
    const hip = { x: 0.9 + dir * 0.055, y: 0.35 + L.torso };
    const ankle = { x: 0.9 + (dir * feet * L.torso) / 2, y: hip.y + 0.3 };
    const armDeg = -90 + dir * arm;
    const e = go(shoulder, armDeg, L.upperArm);
    return {
      ear: { x: 0.9 + dir * 0.03, y: 0.25 }, shoulder, elbow: e,
      wrist: go(e, armDeg + dir * (180 - elbow), L.forearm), hip,
      knee: { x: (hip.x + ankle.x) / 2, y: (hip.y + ankle.y) / 2 }, ankle,
      heel: { x: ankle.x, y: ankle.y + 0.02 }, toe: { x: ankle.x + dir * 0.02, y: ankle.y + 0.04 },
    };
  };
  return makePose(one(1, o.left ?? arms), one(-1, o.right ?? arms));
}

/** Drives a tracker at 30 fps through interpolated poses and collects its events. */
export class Player<P extends Record<string, number>> {
  t = 0;
  events: TrackerEvent[] = [];
  last!: Snapshot;
  private current: P;

  private readonly tracker: Tracker;

  constructor(private exercise: Exercise, private pose: (p: P) => Pose, rest: P) {
    this.tracker = exercise.createTracker();
    this.current = rest;
  }

  to(target: Partial<P>, ms: number): this {
    const from = this.current;
    const frames = Math.max(1, Math.round(ms / (1000 / 30)));
    for (let i = 1; i <= frames; i++) {
      const p = { ...from };
      for (const k of Object.keys(target) as (keyof P)[]) {
        p[k] = (from[k] + (target[k]! - from[k]) * (i / frames)) as P[keyof P];
      }
      this.current = p;
      this.frame(this.pose(p));
    }
    return this;
  }

  hold(ms: number): this {
    return this.to({}, ms);
  }

  lose(ms: number): this {
    for (let i = 0; i < ms / (1000 / 30); i++) this.frame(null);
    return this;
  }

  /** Time passes with no frames at all, as when a tab is backgrounded. */
  stall(ms: number): this {
    this.t += ms;
    return this;
  }

  private frame(pose: Pose | null): void {
    this.t += 1000 / 30;
    this.last = this.tracker.update(pose && new Body(pose, ASPECT, this.exercise.plane), this.t);
    this.events.push(...this.last.events);
  }

  rejections(): string[] {
    return this.events.flatMap((e) => (e.type === 'reject' ? [e.cue] : []));
  }
}
