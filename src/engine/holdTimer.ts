import type { Body } from '../pose/body';
import { FaultFilter } from './faultFilter';
import type { Fault, Snapshot, Tone, Tracker, TrackerEvent } from './types';

export interface HoldSpec {
  /**
   * Everything wrong with this frame, most important first. Empty means perfect
   * form; null means the required joints can't be seen.
   */
  createCheck(): (body: Body) => Fault[] | null;
}

/** Correct form needed before the clock starts. */
const READY_MS = 1000;
/** Tolerance for estimator jitter. Never credited to the hold. */
const FAULT_MS = 450;
const LOST_MS = 1200;

const LOST: Fault = { id: 'lost', cue: 'Get your whole body in frame' };

/**
 * Times a static hold. The clock starts once form is right and stops for good
 * at the first real fault, crediting time only up to the last correct frame.
 */
export class HoldTimer implements Tracker {
  private readonly check: (body: Body) => Fault[] | null;
  private readonly faultFilter = new FaultFilter(FAULT_MS);
  private phase: 'setup' | 'holding' | 'ended' = 'setup';
  private startedAt: number | null = null;
  private lastGoodT = 0;
  private endCue = '';

  constructor(spec: HoldSpec) {
    this.check = spec.createCheck();
  }

  update(body: Body | null, t: number): Snapshot {
    if (this.phase === 'ended') return this.snapshot(this.endCue, 'bad');

    const seen = body && this.check(body);
    const faults = seen ?? [LOST];

    if (this.phase === 'setup') {
      if (faults.length || (this.startedAt !== null && t - this.lastGoodT > LOST_MS)) {
        this.startedAt = null;
      }
      if (faults.length) return this.snapshot(faults[0].cue, 'neutral');
      this.startedAt ??= t;
      this.lastGoodT = t;
      if (t - this.startedAt < READY_MS) return this.snapshot('Hold it there…', 'neutral');
      this.phase = 'holding';
      this.startedAt = t;
      return this.snapshot('Hold', 'good', [{ type: 'ready' }]);
    }

    // Also covers a stalled camera: unseen time is never credited.
    if (t - this.lastGoodT > LOST_MS) return this.end(faults[0] ?? LOST);
    const fault = this.faultFilter.update(faults.filter((f) => f !== LOST), t);
    if (fault) return this.end(fault);
    if (faults.length) return this.snapshot(faults[0].cue, 'bad');
    this.lastGoodT = t;
    return this.snapshot('Hold', 'good');
  }

  private end(fault: Fault): Snapshot {
    this.phase = 'ended';
    this.endCue = fault.cue;
    return this.snapshot(fault.cue, 'bad', [{ type: 'ended', cue: fault.cue, heldMs: this.heldMs }]);
  }

  private get heldMs(): number {
    return this.phase === 'setup' || this.startedAt === null ? 0 : this.lastGoodT - this.startedAt;
  }

  private snapshot(cue: string, tone: Tone, events: TrackerEvent[] = []): Snapshot {
    return {
      cue, tone, active: this.phase === 'holding',
      reps: 0, rejected: 0, heldMs: this.heldMs, ended: this.phase === 'ended', events,
    };
  }
}
