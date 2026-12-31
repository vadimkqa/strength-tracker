import type { Workout } from './data';
import { addDays, localDate, monday } from './calendar';
import { findExercise, MUSCLES, type Muscle } from './exercise-library';
import { completedWorkout } from './records';
import { trainingZone } from './settings';
import { loggedSet } from './workout-results';

const musclesOf = (name: string): { main: readonly Muscle[]; assist: readonly Muscle[] } | null => {
  // A plan entry may just name a muscle, such as "Core".
  const named = MUSCLES.find((m) => m.toLowerCase() === name.trim().toLowerCase());
  return named ? { main: [named], assist: [] } : (findExercise(name) ?? null);
};
export interface MuscleWeek {
  sets: { muscle: Muscle; sets: number }[];
  /** Exercises the library does not know, so they are missing from the totals. */
  unknown: string[];
}
/** Logged sets per muscle in one calendar week; `back` counts weeks into the past. */
export function muscleWeek(history: Workout[], now = Date.now(), back = 0): MuscleWeek {
  const week = addDays(monday(localDate(now, trainingZone())), -7 * back);
  const totals = new Map<Muscle, number>(),
    unknown = new Set<string>();
  for (const w of history) {
    if (!completedWorkout(w) || w.isTest || w.finished! > now) continue;
    if (monday(localDate(w.finished!, trainingZone())) !== week) continue;
    for (const e of w.exercises) {
      const sets = e.sets.filter((s) => loggedSet(e, s)).length;
      if (!sets) continue;
      const muscles = musclesOf(e.name);
      if (!muscles) {
        unknown.add(e.name);
        continue;
      }
      for (const m of muscles.main) totals.set(m, (totals.get(m) || 0) + sets);
      for (const m of muscles.assist) totals.set(m, (totals.get(m) || 0) + sets / 2);
    }
  }
  return {
    sets: MUSCLES.map((muscle) => ({ muscle, sets: totals.get(muscle) || 0 })),
    unknown: [...unknown],
  };
}
