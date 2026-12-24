import type { Data, Workout } from './data';
import { savedWorkoutName } from './workout-completion';

/** Sessions whose workout or exercise names contain every typed word. */
export function searchHistory(data: Data, query: string): Workout[] {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return data.history;
  return data.history.filter((w) => {
    const text = [savedWorkoutName(data, w), ...w.exercises.map((e) => e.name)]
      .join(' ')
      .toLowerCase();
    return words.every((word) => text.includes(word));
  });
}
