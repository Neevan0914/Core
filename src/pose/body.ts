import { angle, dist, mid, type Point } from './geometry';

/** A MediaPipe normalised landmark: x and y run 0..1 across the frame, y points down. */
export interface Landmark {
  x: number;
  y: number;
  visibility?: number;
}

export type Joint =
  | 'ear' | 'shoulder' | 'elbow' | 'wrist' | 'hip' | 'knee' | 'ankle' | 'heel' | 'toe';

export type SideName = 'left' | 'right';

/** MediaPipe's 33-point topology, keyed by the joints we use. */
export const LANDMARK_INDEX: Record<SideName, Record<Joint, number>> = {
  left: { ear: 7, shoulder: 11, elbow: 13, wrist: 15, hip: 23, knee: 25, ankle: 27, heel: 29, toe: 31 },
  right: { ear: 8, shoulder: 12, elbow: 14, wrist: 16, hip: 24, knee: 26, ankle: 28, heel: 30, toe: 32 },
};

const JOINTS = Object.keys(LANDMARK_INDEX.left) as Joint[];

/** Below this, MediaPipe is guessing where the joint is rather than seeing it. */
const MIN_VISIBILITY = 0.5;
/** Joints may sit marginally outside the frame before we stop trusting them. */
const FRAME_MARGIN = 0.03;

export type Side = Record<Joint, Point> & { name: SideName };

/**
 * One frame of pose, in units of frame height so that angles are true angles
 * regardless of the video's aspect ratio.
 */
export class Body {
  readonly left: Side;
  readonly right: Side;
  readonly shoulders: Point;
  readonly hips: Point;
  /** Mid-shoulder to mid-hip length: our body-relative unit of measurement. */
  readonly torso: number;

  constructor(private readonly landmarks: readonly Landmark[], aspect: number) {
    const side = (name: SideName): Side => {
      const out = { name } as Side;
      for (const j of JOINTS) {
        const l = landmarks[LANDMARK_INDEX[name][j]];
        out[j] = { x: l.x * aspect, y: l.y };
      }
      return out;
    };
    this.left = side('left');
    this.right = side('right');
    this.shoulders = mid(this.left.shoulder, this.right.shoulder);
    this.hips = mid(this.left.hip, this.right.hip);
    this.torso = Math.max(dist(this.shoulders, this.hips), 1e-6);
  }

  side(name: SideName): Side {
    return name === 'left' ? this.left : this.right;
  }

  /**
   * Apparent shoulder width relative to torso length. Around 0.7 when the chest
   * faces the camera, near 0 when the person is side-on.
   */
  get openness(): number {
    return dist(this.left.shoulder, this.right.shoulder) / this.torso;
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
