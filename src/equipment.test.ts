import 'fake-indexeddb/auto';
import { it, expect } from 'vitest';
import { progressionFixture } from '../tests/progression-fixture';
import { createWorkout, emptyData, loadData, mergeBackup, parseData, finishWorkout } from './data';
import { createDatabaseBackup, restoreDatabaseBackup } from './backup';
import { equipmentKey, recordIdentity, equipmentName, ORIGINAL } from './equipment';
import { switchEquipment, addPerformanceSet } from './performance';
import { progressionSuggestion, progressionTimeline } from './progression';
import { exerciseRecords, chartPoints } from './records';
import { sessionRecords, workoutStatistics } from './workout-results';
import { workoutStreakReason } from './streak';
import { startSet, stopSet } from './controller';

function fixture() {
  const data = progressionFixture(true);
  const w = data.active!,
    e = w.exercises[0],
    parent = recordIdentity(e);
  const machine = equipmentKey(parent, 'machine');
  data.equipment = {
    [parent]: {
      variants: [
        { id: ORIGINAL, name: 'Barbell' },
        { id: 'machine', name: 'Smith' },
      ],
      defaultId: ORIGINAL,
      lastId: 'machine',
    },
  };
  data.progressionPreferences = {
    enabled: true,
    increments: { [parent]: '0.25', [machine]: '0.125' },
  };
  for (const old of [...data.history]) {
    const copy = structuredClone(old);
    copy.id += '-smith';
    copy.exercises[0].variantId = 'machine';
    copy.exercises[0].sets.forEach((s) =>
      Object.assign(s, { variantId: 'machine', weight: '55.125' }),
    );
    data.history.push(copy);
  }
  return { data, w, e, parent, machine };
}
it('keeps imported prescriptions and original history intact and uses the last choice until a new default is set', () => {
  const { data, w, e, parent } = fixture();
  const original = structuredClone(data.history);
  const begin = () =>
    createWorkout(w.name, w.week, data.plan, Date.now(), data.history, undefined, data.equipment)
      .exercises[0];
  expect(begin().sets[0]).toMatchObject({
    weight: '55.125',
    variantId: 'machine',
    prescription: e.sets[0].prescription,
  });
  delete data.equipment![parent].lastId;
  expect(begin().sets[0]).toMatchObject({ weight: '100', variantId: ORIGINAL });
  data.equipment![parent].variants[0].name = 'Rack 1';
  expect(equipmentName(data, e, data.history[0].exercises[0].sets[0])).toBe('Rack 1');
  expect(data.history).toEqual(original);
});
it('independent increments and suggestions respect Easy vs Hard and explicit aliases', () => {
  const { data, w, e } = fixture();
  const suggestion = () => progressionSuggestion(w, e, data.history, data.progressionPreferences);
  expect(suggestion().targets[0].weight).toBe('100.25');
  const easy = structuredClone(data.history.at(-1)!);
  easy.id = 'easy';
  easy.finished = w.started - 1;
  easy.exercises[0].exerciseIntensity = 'EASY';
  easy.exercises[0].sets[0].weight = '20';
  data.history.push(easy);
  data.history[3].exercises[0].name = 'Bench press alias';
  switchEquipment(w, e, 'machine', data.history);
  expect(e.previousPerformance?.sets[1].weight).toBe('55.125');
  expect(suggestion().targets[0].weight).toBe('55.25');
  e.exerciseIntensity = 'EASY';
  switchEquipment(w, e, 'machine', data.history);
  expect(e.previousPerformance?.sets[1].weight).toBe('20');
  expect(suggestion().action).toBe('maintain');
  switchEquipment(w, e, ORIGINAL, data.history);
  expect(e.previousPerformance).toBeUndefined();
  expect(suggestion().action).toBe('insufficient');
});
it('keeps completed and timed sets fixed, preserves drafts and assigns new sets to the selected variant', () => {
  const { data, w, e } = fixture();
  const running = startSet(w, w.started + 1000);
  expect(() => switchEquipment(running, running.exercises[0], 'machine', data.history)).toThrow(
    /running/,
  );
  const stopped = stopSet(running, w.started + 3000);
  const before = structuredClone(stopped),
    ex = stopped.exercises[0];
  ex.sets[1].weight = '7.';
  switchEquipment(stopped, ex, 'machine', data.history);
  expect(ex.sets[0]).toEqual(before.exercises[0].sets[0]);
  expect(ex.sets[1]).toMatchObject({ weight: '7.', variantId: 'machine' });
  expect(stopped.controller).toEqual(before.controller);
  addPerformanceSet(ex);
  expect(ex.sets.at(-1)?.variantId).toBe('machine');
});
it('splits mixed sessions for reps, weight, estimates, volume and timelines without multiplying workouts or streak credit', () => {
  const { data, w, e, parent, machine } = fixture();
  e.sets[0].done = true;
  switchEquipment(w, e, 'machine', data.history);
  Object.assign(e.sets[1], { done: true, reps: '9' });
  const saved = finishWorkout(data),
    latest = saved.history[0];
  expect(workoutStreakReason(latest)).toBeNull();
  expect(workoutStatistics(latest)).toMatchObject({ sets: 2, exercises: 1 });
  expect(saved.history).toHaveLength(data.history.length + 1);
  const rows = exerciseRecords(saved.history);
  expect(rows).toHaveLength(2);
  const smith = rows.find((r) => r.id === machine)!,
    bar = rows.find((r) => r.id === parent)!;
  expect(smith.history.at(-1)?.prs).toEqual({ reps: true, weight: false, strength: true });
  expect(bar.history.at(-1)?.prs).toEqual({ reps: false, weight: false, strength: false });
  expect(chartPoints(smith, 'volume').at(-1)?.value).toBe(496.125);
  expect(chartPoints(bar, 'weight').at(-1)?.value).toBe(100);
  expect(progressionTimeline(saved.history, machine).at(-1)?.label).toMatch(/Insufficient/);
  expect(sessionRecords(latest, data.history, data)).toMatchObject([
    { name: 'Bench Press · Smith', weight: 55.125 },
  ]);
  expect(sessionRecords(latest, data.history.slice(0, 2), data)).toEqual([]);
});
it('round trips equipment, archived history and active identifiers through database backup, additive restore and reopen', async () => {
  const { data, w, e, parent } = fixture();
  switchEquipment(w, e, 'machine', data.history);
  data.equipment![parent].defaultId = 'machine';
  data.equipment![parent].variants[0].archived = true;
  const db = crypto.randomUUID();
  const exported = await createDatabaseBackup(data, crypto.randomUUID());
  await restoreDatabaseBackup(emptyData(), JSON.parse(JSON.stringify(exported)), true, db);
  const restored = await loadData({ getItem: () => null }, db);
  expect(restored.equipment).toEqual(data.equipment);
  expect(restored.active).toEqual(w);
  expect(restored.progressionPreferences).toEqual(data.progressionPreferences);
  expect(restored.history.find((h) => h.id === data.history[2].id)).toEqual(data.history[2]);
  expect(mergeBackup(restored, parseData(emptyData())).equipment).toEqual(data.equipment);
  const other = structuredClone(data);
  other.equipment![parent].variants.push({ id: 'cable', name: 'Cable' });
  expect(mergeBackup(restored, other).equipment![parent].variants).toHaveLength(3);
  data.equipment![parent].variants.pop();
  expect(() => parseData(data)).toThrow(/equipment/);
});
