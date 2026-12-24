import type { Workout } from './data';
import { addDays, localDate, monday } from './calendar';
import { completedWorkout } from './records';
import { STREAK_TIME_ZONE } from './streak';

/** Sessions per Vienna date, so the calendar agrees with history and streaks. */
export function trainedDays(history: Workout[], now = Date.now()) {
  const days = new Map<string, Workout[]>();
  for (const w of history) {
    if (!completedWorkout(w) || w.isTest || w.finished! > now) continue;
    const date = localDate(w.finished!, STREAK_TIME_ZONE);
    days.set(date, [...(days.get(date) || []), w]);
  }
  return days;
}
/** Whole Monday-first weeks covering a YYYY-MM month. */
export function monthGrid(month: string) {
  const first = monday(`${month}-01`);
  const dates: string[] = [];
  for (let date = first; date < `${month}-32` || dates.length % 7; date = addDays(date, 1))
    dates.push(date);
  return dates;
}
export function shiftMonth(month: string, by: number) {
  const [year, m] = month.split('-').map(Number);
  return new Date(Date.UTC(year, m - 1 + by, 1)).toISOString().slice(0, 7);
}
