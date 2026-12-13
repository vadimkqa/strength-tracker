import { savedIntensity } from './records';
import {
  exerciseIdentity,
  recordIdentity,
  ORIGINAL,
  initialVariant,
  type EquipmentLibrary,
} from './equipment';
export { exerciseIdentity } from './equipment';
import { normalizedWeight, weightValue } from './weight';
import type { Exercise, SetEntry, Workout } from './data';
export interface PreviousSet {
  weight: string;
  reps: string;
}
export interface PerformanceReference {
  workoutId: string;
  finished: number;
  sets: Record<string, PreviousSet>;
}

export function setNumber(set: SetEntry, index: number): number | null {
  return set.prescription ? set.prescription.number : index + 1;
}
function week(workout: Workout) {
  return workout.cycleWeek ? String(workout.cycleWeek) : workout.name.match(/^Week (\d+) ·/)?.[1];
}
export function previousPerformance(
  workout: Workout,
  exercise: Exercise,
  history: Workout[],
): PerformanceReference | undefined {
  const identity = recordIdentity(exercise);
  const intensity = (ex: Exercise, w: Workout) => {
    // Keep the legacy exercise-only matching rule for unconfigured movements.
    const level = exercise.variantId ? savedIntensity(w, ex) : 'unknown';
    return level === 'unknown' ? (ex.exerciseIntensity || '').trim().toUpperCase() : level;
  };
  const matches = (s: SetEntry) =>
    s.done &&
    !s.skipped &&
    !s.needsLogging &&
    (s.variantId ?? ORIGINAL) === (exercise.variantId ?? ORIGINAL);
  const candidates = history
    .filter((w) => Number.isFinite(w.finished))
    .flatMap((w) =>
      w.exercises
        .filter(
          (ex) =>
            recordIdentity(ex) === identity &&
            intensity(ex, w) === intensity(exercise, workout) &&
            ex.sets.some(matches),
        )
        .map((ex) => ({
          w,
          ex,
          rank: w.name === workout.name ? 2 : week(w) && week(w) === week(workout) ? 1 : 0,
        })),
    );
  candidates.sort((a, b) => b.rank - a.rank || b.w.finished! - a.w.finished!);
  const chosen = candidates[0];
  if (!chosen) return undefined;
  const sets: Record<string, PreviousSet> = {};
  chosen.ex.sets.forEach((s, i) => {
    const n = setNumber(s, i);
    if (
      n === null ||
      chosen.ex.sets.filter((x, j) => setNumber(x, j) === n).length !== 1 ||
      !matches(s) ||
      weightValue(s.weight) === null ||
      !Number.isInteger(Number(s.reps)) ||
      Number(s.reps) <= 0
    )
      return;
    sets[n] = { weight: normalizedWeight(s.weight)!, reps: String(s.reps) };
  });
  return { workoutId: chosen.w.id, finished: chosen.w.finished!, sets };
}
export function suggestSet(ex: Exercise, set: SetEntry, index: number): SetEntry {
  const number = setNumber(set, index);
  const previous = number === null ? undefined : ex.previousPerformance?.sets[number];
  return {
    ...set,
    ...(ex.variantId ? { variantId: ex.variantId } : {}),
    weight: previous?.weight ?? '',
    reps: previous?.reps ?? '',
    done: false,
  };
}
export function preparePerformance(
  workout: Workout,
  history: Workout[],
  equipment?: EquipmentLibrary,
): Workout {
  const result = structuredClone(workout);
  result.exercises.forEach((ex) => {
    ex.exerciseKey ||= exerciseIdentity(ex.name);
    const group = equipment?.[recordIdentity(ex)];
    if (group) ex.variantId = initialVariant(group);
    ex.previousPerformance = previousPerformance(result, ex, history);
    ex.sets = ex.sets.map((s, i) => suggestSet(ex, s, i));
  });
  return result;
}
export function addPerformanceSet(ex: Exercise): void {
  const set: SetEntry = { weight: '', reps: '', done: false };
  if (ex.sets.some((s) => s.prescription))
    set.prescription = {
      number: Math.max(0, ...ex.sets.map((s, i) => setNumber(s, i) ?? 0)) + 1,
      minReps: null,
      maxReps: null,
      effort: '',
      source: 'Manually added',
    };
  ex.sets.push(suggestSet(ex, set, ex.sets.length));
}

// Called inside the same cloned data transaction as the preference change.
export function switchEquipment(w: Workout, e: Exercise, id: string, history: Workout[]) {
  if (w.finished !== undefined || w.controller?.running)
    throw Error('Stop the running set before switching equipment.');
  const prior = e.previousPerformance;
  e.variantId = id;
  e.previousPerformance = previousPerformance(w, e, history);
  e.sets.forEach((s, i) => {
    if (s.done || s.timing || s.needsLogging) return;
    const old = prior?.sets[setNumber(s, i) ?? -1];
    // Only refresh untouched suggestions. Keep manual drafts, including incomplete decimals.
    const next = suggestSet(e, s, i);
    for (const field of ['weight', 'reps'] as const)
      if (!s.entered?.[field] && s[field] === (old?.[field] ?? '')) s[field] = next[field];
    s.variantId = id;
  });
}
