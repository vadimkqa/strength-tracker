import { expect, test } from 'vitest';
import { createWorkout, emptyData } from './data';
import { logSelected, restTarget, startSet } from './controller';

const fresh = () => createWorkout('Tuesday · Bench focus', 'heavy', emptyData().plan, 1000);

test('one tap completes the selected set, starts rest and selects the next', () => {
  let w = fresh();
  Object.assign(w.exercises[0].sets[0], { weight: '100', reps: '5' });
  Object.assign(w.exercises[0].sets[1], { weight: '100', reps: '5' });
  w = logSelected(w, 5000);
  expect(w.exercises[0].sets[0]).toMatchObject({ done: true });
  expect(w.exercises[0].sets[0].timing).toBeUndefined();
  expect(w.controller).toMatchObject({ phase: 'rest', warmupEnded: 5000 });
  expect(w.controller!.selected!.setId).toBe(w.exercises[0].sets[1].id);
  expect(restTarget(w)).toBe(w.exercises[0].rest);
  w = logSelected(w, 9000);
  expect(w.controller!.rests).toEqual([
    expect.objectContaining({ durationMs: 4000, afterSetId: w.exercises[0].sets[0].id }),
  ]);
});
test('does nothing without valid numbers, during a timed set or on a double tap', () => {
  let w = fresh();
  expect(logSelected(w, 5000).exercises[0].sets[0].done).toBe(false);
  Object.assign(w.exercises[0].sets[0], { weight: '100', reps: '5' });
  const running = startSet(w, 5000);
  expect(logSelected(running, 9000).exercises[0].sets[0].done).toBe(false);
  Object.assign(w.exercises[0].sets[1], { weight: '100', reps: '5' });
  w = logSelected(w, 9000);
  expect(logSelected(w, 9100).exercises[0].sets[1].done).toBe(false);
});
