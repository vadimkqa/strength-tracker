import { expect, test } from 'vitest';
import type { Exercise, Workout } from './data';
import { performanceKey } from './equipment';
import { exerciseInsights, newRecords } from './exercise-insights';

const exercise = (sets: [string, string][], extra: Partial<Exercise> = {}): Exercise => ({
  id: 'e',
  name: 'Bench Press',
  rest: 120,
  sets: sets.map(([weight, reps], i) => ({ id: `s${i}`, weight, reps, done: true })),
  ...extra,
});
const session = (id: string, at: number, e: Exercise, extra: Partial<Workout> = {}): Workout => ({
  id,
  name: 'x',
  week: 'heavy',
  started: at - 1000,
  finished: at,
  restEnd: null,
  restSeconds: null,
  exercises: [e],
  ...extra,
});
const key = performanceKey(exercise([]));

test('best and recent sessions come from finished sessions of the same exercise and equipment', () => {
  const history = [
    session('new', 3e6, exercise([['90', '5']])),
    session('old', 1e6, exercise([['100', '6']])),
    session('mid', 2e6, exercise([['100', '5']])),
    session('cancelled', 4e6, exercise([['200', '5']]), { cancelled: true }),
    session('test', 4e6, exercise([['200', '5']]), { isTest: true }),
    session('other', 4e6, exercise([['200', '5']], { name: 'Squat' })),
    session(
      'machine',
      4e6,
      exercise([['200', '5']], {
        sets: [{ id: 'm', weight: '200', reps: '5', done: true, variantId: 'smith' }],
      }),
    ),
  ];
  const { best, recent } = exerciseInsights(history, key);
  expect(best).toEqual({ weight: 100, reps: 6 });
  expect(recent.map((s) => s.at)).toEqual([3e6, 2e6, 1e6]);
  expect(exerciseInsights(history, key, 1).recent).toHaveLength(1);
});
test('a record must beat history and earlier sets; first performances and assistance never count', () => {
  const best = { weight: 100, reps: 5 };
  const e = exercise([
    ['100', '5'],
    ['102.5', '3'],
    ['101', '8'],
    ['102.5', '4'],
  ]);
  expect([...newRecords(e, key, best)].map((s) => s.id)).toEqual(['s1', 's3']);
  expect(newRecords(e, key, null).size).toBe(0);
  const pending = exercise([['150', '5']]);
  pending.sets[0].done = false;
  expect(newRecords(pending, key, best).size).toBe(0);
  const assisted = exercise([['150', '5']], { name: 'Assisted Pull-up' });
  expect(newRecords(assisted, performanceKey(assisted), best).size).toBe(0);
});
