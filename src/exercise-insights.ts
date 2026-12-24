import type { Exercise, SetEntry, Workout } from './data';
import { equipmentKey, performanceKey, recordIdentity } from './equipment';
import { completedWorkout, loadKind } from './records';
import { weightValue } from './weight';
import { beatsRecord, loggedSet, type PersonalRecord } from './workout-results';

export interface ExerciseSession {
  at: number;
  sets: PersonalRecord[];
}
export interface ExerciseInsights {
  best: PersonalRecord | null;
  recent: ExerciseSession[];
}
/** Best set and newest sessions of this exact exercise and equipment, from finished history. */
export function exerciseInsights(history: Workout[], key: string, limit = 5): ExerciseInsights {
  const sessions: ExerciseSession[] = [];
  let best: PersonalRecord | null = null;
  for (const w of history) {
    if (!completedWorkout(w) || w.isTest) continue;
    const sets: PersonalRecord[] = [];
    for (const e of w.exercises) {
      const parent = recordIdentity(e);
      for (const s of e.sets) {
        // Identity first: it rules out most sets before their numbers are parsed.
        if (equipmentKey(parent, s.variantId) !== key || !loggedSet(e, s)) continue;
        const set = { weight: weightValue(s.weight)!, reps: Number(s.reps) };
        sets.push(set);
        if (!best || beatsRecord(set, best)) best = set;
      }
    }
    if (sets.length) sessions.push({ at: w.finished!, sets });
  }
  return { best, recent: sessions.sort((a, b) => b.at - a.at).slice(0, limit) };
}
/**
 * Sets in this session that raised the record when they were logged, in row order. A first ever
 * performance is a baseline, and more assistance is never an improvement.
 */
export function newRecords(e: Exercise, key: string, best: PersonalRecord | null): Set<SetEntry> {
  const records = new Set<SetEntry>();
  if (!best || loadKind(e) === 'assisted') return records;
  let top = best;
  for (const s of e.sets) {
    if (!loggedSet(e, s) || performanceKey(e, s) !== key) continue;
    const set = { weight: weightValue(s.weight)!, reps: Number(s.reps) };
    if (!beatsRecord(set, top)) continue;
    records.add(s);
    top = set;
  }
  return records;
}
