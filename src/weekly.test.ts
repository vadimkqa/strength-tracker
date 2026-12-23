import { expect, test } from 'vitest';
import { createWorkout, emptyData, type Workout } from './data';
import { weeklyTraining } from './weekly';

const now = Date.parse('2026-07-15T12:00:00Z'); // Wednesday
const workout = (finished: string, extra: Partial<Workout> = {}): Workout => {
  const at = Date.parse(finished);
  const w = createWorkout('Tuesday · Bench focus', 'heavy', emptyData().plan, at - 3_600_000);
  Object.assign(w.exercises[0].sets[0], { weight: '100', reps: '5', done: true });
  Object.assign(w.exercises[0].sets[1], { weight: '82.5', reps: '4', done: true });
  return { ...w, finished: at, ...extra };
};

test('buckets finished sessions into Vienna Monday weeks, keeping empty weeks', () => {
  const weeks = weeklyTraining(
    [
      workout('2026-07-14T10:00:00Z'),
      // 23:30 UTC on Sunday is already Monday in Vienna.
      workout('2026-07-12T22:30:00Z'),
      workout('2026-06-30T10:00:00Z'),
    ],
    now,
  );
  expect(weeks).toHaveLength(8);
  expect(weeks.at(-1)).toEqual({ week: '2026-07-13', workouts: 2, sets: 4, volume: 1660 });
  expect(weeks.at(-2)).toEqual({ week: '2026-07-06', workouts: 0, sets: 0, volume: 0 });
  expect(weeks.at(-3)).toMatchObject({ week: '2026-06-29', workouts: 1, sets: 2 });
});
test('ignores practice, cancelled and unfinished sessions', () => {
  const ignored = [
    workout('2026-07-14T10:00:00Z', { streakExcluded: true }),
    workout('2026-07-14T10:00:00Z', { cancelled: true }),
    workout('2026-07-14T10:00:00Z', { finished: undefined }),
  ];
  expect(weeklyTraining(ignored, now).every((w) => w.workouts === 0 && w.volume === 0)).toBe(true);
});
