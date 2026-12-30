import { angle, dist, mid, type Point } from './geometry';

/** A MediaPipe normalised landmark: x and y run 0..1 across the frame, y points down. */
export interface Landmark {
  x: number;
  y: number;
  visibility?: number;
}

/** What the model reports for one person in one frame. */
export interface Pose {
  /** Where joints appear in the picture. */
  image: readonly Landmark[];
  /** Estimated 3D positions in metres. y points down, z away from the camera. */
  world: readonly Required<Point>[];
}

/** The plane an exercise moves in: bending seen from the side, or spreading seen from the front. */
export type Plane = 'side' | 'front';

export type Joint =
  | 'ear' | 'shoulder' | 'elbow' | 'wrist' | 'hip' | 'knee' | 'ankle' | 'heel' | 'toe';

export type SideName = 'left' | 'right';

/** MediaPipe's 33-point topology, keyed by the joints we use. */
export const LANDMARK_INDEX: Record<SideName, Record<Joint, number>> = {
  left: { ear: 7, shoulder: 11, elbow: 13, wrist: 15, hip: 23, knee: 25, ankle: 27, heel: 29, toe: 31 },
  right: { ear: 8, shoulder: 12, elbow: 14, wrist: 16, hip: 24, knee: 26, ankle: 28, heel: 30, toe: 32 },
};

const JOINTS = Object.keys(LANDMARK_INDEX.left) as Joint[];

/**
 * Low, because limbs partly hidden behind the body score 0.2 to 0.4 from the
 * front and the 3D estimate is still usable there.
 */
const MIN_VISIBILITY = 0.2;
/** Joints may sit a little outside the frame before we stop trusting them. */
const FRAME_MARGIN = 0.08;

export type Side = Record<Joint, Point> & { name: SideName };

/** Ramps from 0 at `from` to 1 at `to`. */
const ramp = (v: number, from: number, to: number) => Math.min(1, Math.max(0, (v - from) / (to - from)));

/**
 * One frame of pose, measured for exercises that move in `plane`.
 *
 * Depth is the noisiest part of a single-camera estimate, but without it angles
 * are only right from one viewpoint. So depth is blended in by how far the user
 * is turned from the ideal view: none when square to it, all of it when not.
 */
export class Body {
  readonly left: Side;
  readonly right: Side;
  /** Joints as they appear in the picture, in frame heights. For movement against the ground. */
  readonly picture: Record<SideName, Side>;
  readonly shoulders: Point;
  readonly hips: Point;
  /** Mid-shoulder to mid-hip length: our body-relative unit of measurement. */
  readonly torso: number;
  /**
   * Apparent shoulder width relative to torso length. Around 0.7 when the chest
   * faces the camera, near 0 when the person is side-on.
   */
  readonly openness: number;
  private readonly landmarks: readonly Landmark[];

  constructor(pose: Pose, aspect: number, plane: Plane) {
    this.landmarks = pose.image;
    const build = (name: SideName, point: (i: number) => Point): Side => {
      const out = { name } as Side;
      for (const j of JOINTS) out[j] = point(LANDMARK_INDEX[name][j]);
      return out;
    };
    const flat = (i: number): Point => ({ x: pose.image[i].x * aspect, y: pose.image[i].y });
    this.picture = { left: build('left', flat), right: build('right', flat) };
    const { left: l, right: r } = this.picture;
    this.openness = dist(l.shoulder, r.shoulder) /
      Math.max(dist(mid(l.shoulder, r.shoulder), mid(l.hip, r.hip)), 1e-6);

    const depth = plane === 'side' ? ramp(this.openness, 0.15, 0.35) : 1 - ramp(this.openness, 0.3, 0.5);
    const solid = (i: number): Point => {
      const p = pose.world[i];
      return { x: p.x, y: p.y, z: p.z * depth };
    };
    this.left = build('left', solid);
    this.right = build('right', solid);
    this.shoulders = mid(this.left.shoulder, this.right.shoulder);
    this.hips = mid(this.left.hip, this.right.hip);
    this.torso = Math.max(dist(this.shoulders, this.hips), 1e-6);
  }

  side(name: SideName): Side {
    return name === 'left' ? this.left : this.right;
  }

  visibility(side: SideName, joints: readonly Joint[]): number {
    const sum = joints.reduce((s, j) => s + (this.landmarks[LANDMARK_INDEX[side][j]].visibility ?? 1), 0);
    return sum / joints.length;
  }

  /** True when every listed joint is confidently detected and inside the frame. */
  sees(side: SideName, joints: readonly Joint[]): boolean {
    return joints.every((j) => {
      const l = this.landmarks[LANDMARK_INDEX[side][j]];
      return (
        (l.visibility ?? 1) >= MIN_VISIBILITY &&
        l.x > -FRAME_MARGIN && l.x < 1 + FRAME_MARGIN &&
        l.y > -FRAME_MARGIN && l.y < 1 + FRAME_MARGIN
      );
    });
  }
}

/**
 * Picks the side of the body nearest the camera, for side-on exercises.
 * Sticky, so near-equal visibility scores don't make measurements jump sides.
 */
export class NearSide {
  private current: SideName | null = null;

  constructor(private readonly joints: readonly Joint[]) {}

  pick(body: Body): SideName {
    const l = body.visibility('left', this.joints);
    const r = body.visibility('right', this.joints);
    if (this.current === null || Math.abs(l - r) > 0.15) this.current = l >= r ? 'left' : 'right';
    return this.current;
  }
}

export const kneeAngle = (s: Side) => angle(s.hip, s.knee, s.ankle);
export const elbowAngle = (s: Side) => angle(s.shoulder, s.elbow, s.wrist);
