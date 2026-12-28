import type { ExerciseId } from './engine/types';

export interface SetRecord {
  exercise: ExerciseId;
  at: number;
  reps: number;
  rejected: number;
  heldMs: number;
}

const KEY = 'core.history';
const LIMIT = 200;

export function loadHistory(): SetRecord[] {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

export function saveSet(record: SetRecord): void {
  try {
    localStorage.setItem(KEY, JSON.stringify([record, ...loadHistory()].slice(0, LIMIT)));
  } catch {
    // Storage full or blocked: losing history must not break the workout.
  }
}
