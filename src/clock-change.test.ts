import { expect, test } from 'vitest';
import { createWorkout, emptyData } from './data';
import { isDoubleTap, logSelected, startSet, stopSet } from './controller';

const HOUR = 3_600_000;
const fresh = () => {
  const w = createWorkout('Tuesday · Bench focus', 'heavy', emptyData().plan, 10 * HOUR);
  for (const s of w.exercises[0].sets) Object.assign(s, { weight: '100', reps: '5' });
  return w;
};
test('only a short forward interval is a double tap', () => {
  expect(isDoubleTap(1000, undefined)).toBe(false);
  expect(isDoubleTap(1000, 1000)).toBe(true);
  expect(isDoubleTap(1599, 1000)).toBe(true);
  expect(isDoubleTap(1600, 1000)).toBe(false);
  expect(isDoubleTap(999, 1000)).toBe(false);
});
test('taps keep working after the clock moves back, and a set never ends before it starts', () => {
  let w = startSet(fresh(), 11 * HOUR);
  w = stopSet(w, 10 * HOUR);
  expect(w.controller!.phase).toBe('rest');
  const { started, ended, durationMs } = w.exercises[0].sets[0].timing!;
  expect({ ended, durationMs }).toEqual({ ended: started, durationMs: 0 });
  // The guard still works on the corrected clock.
  expect(startSet(w, 10 * HOUR + 100).controller!.phase).toBe('rest');
  w = startSet(w, 9 * HOUR);
  expect(w.controller!.phase).toBe('set');
  w = stopSet(w, 9 * HOUR + 30_000);
  expect(w.exercises[0].sets[1].timing!.durationMs).toBe(30_000);
  w = logSelected(w, 8 * HOUR);
  expect(w.exercises[0].sets[2].done).toBe(true);
});
