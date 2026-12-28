import type { Fault } from './types';

/**
 * Pose estimates jitter, so a fault only counts once it has been seen
 * continuously for `holdMs`.
 */
export class FaultFilter {
  private since = new Map<string, number>();

  constructor(private readonly holdMs: number) {}

  /** Returns the most important fault that has persisted long enough, if any. */
  update(faults: readonly Fault[], t: number): Fault | null {
    const present = new Set(faults.map((f) => f.id));
    for (const id of this.since.keys()) if (!present.has(id)) this.since.delete(id);
    for (const f of faults) if (!this.since.has(f.id)) this.since.set(f.id, t);
    return faults.find((f) => t - this.since.get(f.id)! >= this.holdMs) ?? null;
  }

  reset(): void {
    this.since.clear();
  }
}
