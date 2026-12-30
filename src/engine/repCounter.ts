import type { Body } from '../pose/body';
import { FaultFilter } from './faultFilter';
import type { Fault, Snapshot, Tone, Tracker, TrackerEvent } from './types';

/**
 * Describes one rep-based exercise as predicates over its measurements `M`.
 *
 *   start ──isAttempt──▶ attempt ──isEnd──▶ (depth reached) ──isStart──▶ rep
 *
 * The gaps between the predicates are the hysteresis that stops jitter
 * around a threshold from producing phantom reps.
 */
export interface RepSpec<M> {
  /** Fresh per tracker, so measurements may keep history (e.g. floor level). */
  createMeasure(): (body: Body, t: number) => M | null;
  /** Why the user isn't in position for this exercise at all, or null if they are. */
  posture(m: M): string | null;
  /** The rest position a rep starts and finishes in. */
  isStart(m: M): boolean;
  /** Clearly moving away from the start: a rep is being attempted. */
  isAttempt(m: M): boolean;
  /** Full range of motion reached. */
  isEnd(m: M): boolean;
  /** Clearly heading back from the end, though not necessarily all the way. */
  isReturning(m: M): boolean;
  /** Form faults visible in this frame, most important first. */
  faults(m: M): Fault[];
  /** Partial achievements in this frame, used by `shortfall` for specific feedback. */
  milestones?(m: M): string[];
  /** What to say when the user returned to the start without reaching the end. */
  shortfall(milestones: ReadonlySet<string>): string;
  /** What to say when the user went for another rep without returning to the start. */
  incompleteReturn: string;
  startCue: string;
  goCue: string;
  returnCue: string;
  minRepMs: number;
  /** Present if the rep must finish with a jump; it is then completed by the landing. */
  jump?: {
    isAirborne(m: M): boolean;
    isGrounded(m: M): boolean;
    missingCue: string;
  };
}

/** Just enough to reject a glitch: someone re-acquired mid-set never stands still for long. */
const READY_MS = 100;
const FAULT_MS = 250;
const LOST_MS = 700;
/** After standing up, how long to wait for take-off before deciding there was no jump. */
const JUMP_WAIT_MS = 400;
/** Shorter than any real jump, but longer than a one-frame tracking blip. */
const AIRBORNE_MS = 60;
/** Knee bend this soon after landing is shock absorption, not a new shallow rep. */
const LANDING_MS = 350;

const LOST_CUE = 'Step back so your whole body is in frame';

interface Attempt {
  startedAt: number;
  endReached: boolean;
  returning: boolean;
  airborne: boolean;
  liftedAt: number | null;
  fault: Fault | null;
  milestones: Set<string>;
  stoodAt: number | null;
  fromLanding: boolean;
}

export class RepCounter<M> implements Tracker {
  private readonly measure: (body: Body, t: number) => M | null;
  private readonly faultFilter = new FaultFilter(FAULT_MS);
  private phase: 'setup' | 'start' | 'attempt' = 'setup';
  private attempt: Attempt | null = null;
  private reps = 0;
  private rejected = 0;
  private readySince: number | null = null;
  /** Last frame in which the user was visible and in position. */
  private lastGoodT: number | null = null;
  private landedAt = -Infinity;
  private events: TrackerEvent[] = [];

  constructor(private readonly spec: RepSpec<M>) {
    this.measure = spec.createMeasure();
  }

  update(body: Body | null, t: number): Snapshot {
    this.events = [];
    const m = body && this.measure(body, t);
    const problem = m ? this.spec.posture(m) : LOST_CUE;

    // A frame gap counts as lost too: we can't vouch for form we didn't see.
    if (this.phase !== 'setup' && t - (this.lastGoodT ?? t) > LOST_MS) this.abandon();
    if (!m || problem) {
      this.readySince = null;
      return this.snapshot(problem ?? LOST_CUE, 'neutral');
    }
    this.lastGoodT = t;

    if (this.phase === 'setup') return this.setup(m, t);

    const fault = this.faultFilter.update(this.spec.faults(m), t);
    if (this.phase === 'start') {
      if (!this.spec.isAttempt(m)) return this.snapshot(fault?.cue ?? this.spec.goCue, fault ? 'bad' : 'good');
      this.begin(t, t - this.landedAt < LANDING_MS);
    }
    return this.track(this.attempt!, m, fault, t);
  }

  private setup(m: M, t: number): Snapshot {
    const fault = this.spec.faults(m)[0];
    if (fault || !this.spec.isStart(m)) {
      this.readySince = null;
      return this.snapshot(fault?.cue ?? this.spec.startCue, 'neutral');
    }
    this.readySince ??= t;
    if (t - this.readySince < READY_MS) return this.snapshot('Hold it there…', 'neutral');
    this.phase = 'start';
    this.faultFilter.reset();
    this.events.push({ type: 'ready' });
    return this.snapshot(this.spec.goCue, 'good');
  }

  private track(a: Attempt, m: M, fault: Fault | null, t: number): Snapshot {
    const { spec } = this;
    if (fault && !a.fault) {
      a.fault = fault;
      this.events.push({ type: 'fault', cue: fault.cue });
    }
    for (const s of spec.milestones?.(m) ?? []) a.milestones.add(s);

    if (spec.jump?.isAirborne(m)) {
      a.liftedAt ??= t;
      if (t - a.liftedAt >= AIRBORNE_MS) a.airborne = true;
    } else {
      a.liftedAt = null;
    }

    if (spec.isEnd(m) && !a.airborne) {
      if (a.endReached && a.returning) {
        // Bounced back down without finishing the last one: that one is void,
        // and this is a fresh attempt already at depth.
        this.reject(a.fault?.cue ?? spec.incompleteReturn);
        this.begin(t, false);
        a = this.attempt!;
      }
      a.endReached = true;
      a.returning = false;
    } else if (a.endReached && spec.isReturning(m)) {
      a.returning = true;
    }

    if (spec.jump) {
      if (a.airborne) {
        if (spec.jump.isGrounded(m)) {
          this.landedAt = t;
          this.finish(a, t);
        }
      } else if (spec.isStart(m)) {
        a.stoodAt ??= t;
        if (!a.endReached && a.fromLanding) this.phase = 'start';
        else if (t - a.stoodAt >= JUMP_WAIT_MS) this.finish(a, t, spec.jump.missingCue);
      } else {
        a.stoodAt = null;
      }
    } else if (spec.isStart(m)) {
      this.finish(a, t);
    }

    if (this.phase === 'start') return this.snapshot(spec.goCue, 'good');
    if (a.fault) return this.snapshot(a.fault.cue, 'bad');
    return this.snapshot(a.endReached ? spec.returnCue : spec.goCue, 'good');
  }

  private begin(t: number, fromLanding: boolean): void {
    this.phase = 'attempt';
    this.attempt = {
      startedAt: t, endReached: false, returning: false, airborne: false, liftedAt: null,
      fault: null, milestones: new Set(), stoodAt: null, fromLanding,
    };
  }

  /** The user is back at the start: decide whether that was a good rep. */
  private finish(a: Attempt, t: number, missing?: string): void {
    this.phase = 'start';
    this.attempt = null;
    if (a.fault) this.reject(a.fault.cue);
    else if (!a.endReached) this.reject(this.spec.shortfall(a.milestones));
    else if (missing) this.reject(missing);
    else if (t - a.startedAt < this.spec.minRepMs) this.reject('Too fast. Control the movement');
    else {
      this.reps++;
      this.events.push({ type: 'rep', count: this.reps });
    }
  }

  private reject(cue: string): void {
    this.rejected++;
    this.events.push({ type: 'reject', cue });
  }

  /** The user left position or went out of view, so any rep in progress is void. */
  private abandon(): void {
    if (this.attempt?.fault) this.reject(this.attempt.fault.cue);
    this.attempt = null;
    this.phase = 'setup';
    this.readySince = null;
    this.faultFilter.reset();
  }

  private snapshot(cue: string, tone: Tone): Snapshot {
    return {
      cue, tone, active: this.phase !== 'setup',
      reps: this.reps, rejected: this.rejected, heldMs: 0, ended: false, events: this.events,
    };
  }
}
