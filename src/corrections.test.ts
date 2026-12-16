import 'fake-indexeddb/auto';
import { test, expect } from 'vitest';
import { cardFixture } from '../tests/exercise-fixture';
import { correct, saveCorrection, wall, instant } from './corrections';
import { emptyData, loadData, saveData, mergeBackup } from './data';
import { createDatabaseBackup, restoreDatabaseBackup } from './backup';
import { recordIdentity, originalEquipment } from './equipment';
import { chartPoints, exerciseRecords } from './records';
import { workoutStatistics } from './workout-results';
import { configureStreak, calculateStreak } from './streak';

test('Vienna midnight and DST use elapsed seconds and reject impossible or ambiguous edits', () => {
  const start = Date.parse('2026-03-28T22:30Z');
  expect(instant('2026-03-29T03:30', start) - start).toBe(3 * 3600000);
  expect(wall(start + 3600000)).toBe('2026-03-29T00:30:00');
  for (const label of ['2026-03-29T02:30', '2026-10-25T02:30', '2026-02-30T12:00'])
    expect(() => instant(label, start)).toThrow();
});
test('correcting accidental overnight moves Vienna week credit once, without changing save time', () => {
  const now = Date.parse('2026-10-13T10:00Z'),
    d = cardFixture(),
    w = d.history[0];
  w.started = Date.parse('2026-10-11T16:00Z');
  w.finished = w.started + 49805000;
  const data = configureStreak(d, { target: 1 }, now);
  const count = (value: typeof d) => calculateStreak(value, now).currentWeek?.chosen?.completed;
  expect(count(data)).toBe(1);
  const result = correct(data, w, { ...w, finished: w.started + 6605000 }, now);
  expect(count(result)).toBe(0);
  expect(result.history[0].savedAt).toBe(w.finished);
  expect(result.history).toHaveLength(1);
  expect(() => correct(data, w, { ...w, finished: w.started - 1 }, now)).toThrow();
});
test('mixed equipment, effort, fractional PRs and charts follow corrected sets', () => {
  const d = cardFixture(),
    w = d.history[0],
    e = w.exercises[0],
    group = originalEquipment();
  group.variants.push({ id: 'cable', name: 'Cable' });
  d.equipment = { [recordIdentity(e)]: group };
  e.progressionEffort = { signature: 'prior' };
  const draft = structuredClone(w);
  Object.assign(draft.exercises[0].sets[0], { variantId: 'cable', weight: '62,125' });
  d.active = { ...structuredClone(w), id: 'active', started: Date.now(), finished: undefined };
  const next = correct(d, w, draft);
  expect(next.active?.started).toBe(d.active.started);
  expect(next.active?.exercises[0].sets).toEqual(e.sets);
  expect(next.history[0].exercises[0].progressionEffort).toBeUndefined();
  expect(e.progressionEffort).toBeDefined();
  expect(workoutStatistics(next.history[0])).toMatchObject({ volume: 917, sets: 2 });
  const records = exerciseRecords(next.history);
  expect(records).toHaveLength(2);
  expect(
    chartPoints(
      records.find((r) => r.variantId === 'cable')!,
      'weight',
    )[0].value,
  ).toBe(62.125);
  draft.exercises[0].sets.pop();
  expect(workoutStatistics(correct(d, w, draft).history[0]).sets).toBe(1);
});
test('atomic correction persists, rejects stale saves and survives old and new backups', async () => {
  const db = crypto.randomUUID(),
    d = cardFixture(),
    w = d.history[0];
  await saveData(d, db);
  const next = await saveCorrection(d, w, { ...w, notes: 'Corrected' }, db);
  await expect(saveCorrection(d, w, w, db)).rejects.toThrow('Reload');
  expect((await loadData({ getItem: () => null }, db)).history).toEqual(next.history);
  const file = await createDatabaseBackup(next, db);
  const restored = await restoreDatabaseBackup(emptyData(), file, true, crypto.randomUUID());
  expect(restored.history).toEqual(next.history);
  expect(mergeBackup(restored, d).history).toEqual(next.history);
  expect(mergeBackup(d, restored).history).toEqual(next.history);
});
