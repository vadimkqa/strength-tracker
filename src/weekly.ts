import { trainingZone } from './settings';
import { importedWorkout, type Workout } from './data';
import { addDays, localDate, monday } from './calendar';
import { completedWorkout, loadKind } from './records';

import { sumVolumes, weightVolume } from './weight';
import { loggedSet } from './workout-results';

export interface TrainingWeek {
  /** Monday of the week, YYYY-MM-DD. */
  week: string;
  workouts: number;
  sets: number;
  /** kg × reps; assistance is not lifted load and is left out. */
  volume: number;
}
/** The last `count` calendar weeks, oldest first, including weeks without training. */
export function weeklyTraining(history: Workout[], now = Date.now(), count = 8): TrainingWeek[] {
  const current = monday(localDate(now, trainingZone()));
  const weeks = Array.from({ length: count }, (_, i) => ({
    week: addDays(current, (i - count + 1) * 7),
    workouts: 0,
    sets: 0,
    volumes: [] as number[],
  }));
  for (const w of history) {
    if (!completedWorkout(w) || w.isTest || w.finished! > now) continue;
    if (w.streakExcluded && !importedWorkout(w)) continue;
    const bucket = weeks.find((b) => b.week === monday(localDate(w.finished!, trainingZone())));
    if (!bucket) continue;
    let sets = 0;
    for (const e of w.exercises)
      for (const s of e.sets) {
        if (!loggedSet(e, s)) continue;
        sets++;
        if (loadKind(e) !== 'assisted') bucket.volumes.push(weightVolume(s.weight, Number(s.reps)));
      }
    if (sets) {
      bucket.workouts++;
      bucket.sets += sets;
    }
  }
  return weeks.map(({ volumes, ...w }) => ({ ...w, volume: sumVolumes(volumes) }));
}
