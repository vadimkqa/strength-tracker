import { expect, test } from 'vitest';
import { createWorkout, emptyData, type Workout } from './data';
import { knownExercises, suggestExercises } from './ExerciseDialog';
import { platesPerSide, usesBarbell } from './plates';
import { searchHistory } from './history-search';
import { monthGrid, shiftMonth, trainedDays } from './training-calendar';

test('plates are per side of a 20 kg bar and only exact loads are offered', () => {
  expect(platesPerSide(100)).toEqual([25, 15]);
  expect(platesPerSide(62.5)).toEqual([20, 1.25]);
  expect(platesPerSide(20)).toEqual([]);
  expect(platesPerSide(19)).toBeNull();
  expect(platesPerSide(61)).toBeNull();
});
test('plate guidance is limited to straight-bar lifts', () => {
  for (const name of ['Bench Press', 'Back Squat', 'Barbell Row', 'Romanian Deadlift'])
    expect(usesBarbell(name)).toBe(true);
  for (const name of ['Dumbbell Bench Press', 'Smith Squat', 'EZ Bar Curl', 'Cable Row'])
    expect(usesBarbell(name)).toBe(false);
});
test('history search matches every word across workout and exercise names', () => {
  const d = emptyData();
  d.history = [createWorkout('Tuesday · Bench focus', 'heavy', d.plan, 1000)];
  expect(searchHistory(d, '  ')).toBe(d.history);
  expect(searchHistory(d, 'bench PRESS')).toHaveLength(1);
  expect(searchHistory(d, 'bench deadlift')).toHaveLength(0);
});
test('the month grid is Monday first and training days use Vienna dates', () => {
  const grid = monthGrid('2026-12');
  expect(grid[0]).toBe('2026-11-30');
  expect(grid.length % 7).toBe(0);
  expect(grid).toContain('2026-12-31');
  expect(shiftMonth('2026-01', -1)).toBe('2025-12');
  const d = emptyData();
  const at = Date.parse('2026-12-01T23:30:00Z');
  const w: Workout = {
    ...createWorkout('Tuesday · Bench focus', 'heavy', d.plan, at - 1000),
    finished: at,
  };
  expect([...trainedDays([w], at + 1).keys()]).toEqual(['2026-12-02']);
});
test('exercise suggestions are unique, recent first and prefer matching starts', () => {
  const d = emptyData();
  const w = createWorkout('Tuesday · Bench focus', 'heavy', d.plan, 1000);
  w.exercises = [{ ...w.exercises[0], name: 'Zercher Squat' }];
  d.history = [w];
  const names = knownExercises(d);
  expect(names[0]).toBe('Zercher Squat');
  expect(new Set(names.map((n) => n.toLowerCase())).size).toBe(names.length);
  expect(suggestExercises(['Incline Press', 'Press Up', 'press'], 'press')).toEqual([
    'Press Up',
    'Incline Press',
  ]);
});
