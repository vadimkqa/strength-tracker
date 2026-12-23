import { expect, test } from 'vitest';
import { createWorkout, emptyData } from './data';
import { restTarget, startSet, stopSet } from './controller';

test('the rest target follows the finished set and is absent otherwise', () => {
  let w = createWorkout('Tuesday · Bench focus', 'heavy', emptyData().plan, 1000);
  expect(restTarget(w)).toBeNull();
  w = startSet(w, 2000);
  expect(restTarget(w)).toBeNull();
  w = stopSet(w, 5000);
  expect(restTarget(w)).toBe(w.exercises[0].rest);
  w.exercises[0].rest = null;
  expect(restTarget(w)).toBeNull();
});
