import type { Body, Plane } from '../pose/body';

export type ExerciseId =
  | 'push-up' | 'jumping-jack' | 'squat' | 'jump-squat'
  | 'plank' | 'side-plank' | 'glute-bridge';

/** A form problem. `id` identifies it across frames; `cue` is what we tell the user. */
export interface Fault {
  id: string;
  cue: string;
}

export type Tone = 'neutral' | 'good' | 'bad';

export type TrackerEvent =
  | { type: 'ready' }
  | { type: 'rep'; count: number }
  /** A repetition was performed but not counted. */
  | { type: 'reject'; cue: string }
  /** A form fault was just confirmed, mid-movement. */
  | { type: 'fault'; cue: string }
  /** A timed hold is over; its time is final. */
  | { type: 'ended'; cue: string; heldMs: number };

export interface Snapshot {
  /** What the user should do or fix right now. */
  cue: string;
  tone: Tone;
  /** False until the user is in position and tracking has started. */
  active: boolean;
  reps: number;
  rejected: number;
  heldMs: number;
  ended: boolean;
  events: TrackerEvent[];
}

export interface Tracker {
  /** Feed one video frame. `body` is null when nobody was detected. `t` is in ms. */
  update(body: Body | null, t: number): Snapshot;
}

export interface ExerciseInfo {
  id: ExerciseId;
  name: string;
  kind: 'reps' | 'hold';
  /** The plane the movement happens in, which decides when depth matters. */
  plane: Plane;
  /** How to place the camera. */
  camera: string;
  /** What has to be right for it to count. */
  rules: string[];
}

export interface Exercise extends ExerciseInfo {
  createTracker(): Tracker;
}
