import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { createWorkout, emptyData, loadData, openStore, parseData, type Data } from './data';
import {
  addHistory,
  exerciseName,
  readHistory,
  readTime,
  saveHistoryImport,
} from './history-import';
import { preparePerformance } from './performance';
import { applySettings } from './settings';
import { personalRecords } from './workout-results';
import { calculateStreak, syncStreaks } from './streak';
import { weeklyTraining } from './weekly';

const STRONG = `Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds,Notes,Workout Notes,RPE
2026-03-02 17:30:00,"Push, heavy",1h 5m,Bench Press (Barbell),W,40.0,10,0,0,"","Felt good",
2026-03-02 17:30:00,"Push, heavy",1h 5m,Bench Press (Barbell),1,80.0,5,0,0,"","Felt good",
2026-03-02 17:30:00,"Push, heavy",1h 5m,Bench Press (Barbell),Rest Timer,,,0,90,"","",
2026-03-02 17:30:00,"Push, heavy",1h 5m,Bench Press (Barbell),2,82.5,5,0,0,"","Felt good",
2026-03-02 17:30:00,"Push, heavy",1h 5m,Bench Press (Dumbbell),1,30,8,0,0,"","Felt good",
2026-03-04 18:00:00,Pull,45m,Pull Up,1,,9,0,0,"","",
2026-03-04 18:00:00,Pull,45m,Running,1,0,0,5,1500,"","",
`;
const HEVY = `"title","start_time","end_time","description","exercise_title","superset_id","exercise_notes","set_index","set_type","weight_lbs","reps","distance_miles","duration_seconds","rpe"
"Legs","28 Mar 2026, 17:29","28 Mar 2026, 18:41","","Squat (Barbell)",,"",0,"warmup",135,5,,,
"Legs","28 Mar 2026, 17:29","28 Mar 2026, 18:41","","Squat (Barbell)",,"",1,"normal",225,5,,,
`;
const noStorage = { getItem: () => null };
const now = Date.parse('2026-04-01T12:00:00Z');
const inPounds = (): Data => ({
  ...emptyData(),
  settings: { version: 1, unit: 'lb', timeZone: 'America/New_York' },
});
afterEach(() => applySettings({}));

describe('history from another app', () => {
  it('reads Strong rows and leaves out warm-ups, rest rows and cardio', async () => {
    const h = await readHistory(STRONG);
    expect(h).toMatchObject({ unit: null, sets: 4, warmups: 1, unsupported: 1 });
    expect(h.workouts.map((w) => [w.title, w.minutes, w.sets.length])).toEqual([
      ['Push, heavy', 65, 3],
      ['Pull', 45, 1],
    ]);
    const semicolons = await readHistory(
      STRONG.replace('"Push, heavy"', 'Push').replace(/,/g, ';'),
    );
    expect(semicolons.sets).toBe(4);
  });
  it('keeps the written time of day and continues matching exercises', async () => {
    const { data, added } = addHistory(emptyData(), await readHistory(STRONG), 'kg', now);
    expect(added).toBe(2);
    const push = data.history[1];
    expect(new Date(push.started).toISOString()).toBe('2026-03-02T16:30:00.000Z');
    expect(push.finished! - push.started).toBe(65 * 60_000);
    expect(push.exercises.map((e) => e.name)).toEqual(['Bench Press', 'Bench Press (Dumbbell)']);
    expect(data.history[0].exercises[0].sets[0]).toMatchObject({ weight: '0', reps: '9' });
    expect(personalRecords(data.history).get('Bench Press')).toEqual({ weight: 82.5, reps: 5 });
    expect(() => parseData(JSON.parse(JSON.stringify(data)))).not.toThrow();
    // The next workout starts from the imported weights.
    const next = createWorkout('tuesday', 'heavy', data.plan);
    const bench = preparePerformance(next, data.history).exercises.find(
      (e) => e.name === 'Bench Press',
    )!;
    expect(bench.sets.slice(0, 2).map((s) => s.weight)).toEqual(['80', '82.5']);
  });
  it('converts only the imported weights, and refuses a unit the file contradicts', async () => {
    const hevy = await readHistory(HEVY);
    expect(hevy).toMatchObject({ unit: 'lb', sets: 1, warmups: 1 });
    const kilos = addHistory(emptyData(), hevy, 'lb', now).data;
    expect(kilos.history[0].exercises[0].sets[0].weight).toBe('102.06');
    const data = inPounds();
    applySettings(data);
    const pounds = addHistory(data, hevy, 'lb', now).data;
    expect(pounds.history[0].exercises[0].sets[0].weight).toBe('225');
    expect(new Date(pounds.history[0].started).toISOString()).toBe('2026-03-28T21:29:00.000Z');
    expect(() => addHistory(emptyData(), hevy, 'kg', now)).toThrow('unit');
  });
  it('adds nothing twice and never changes the streak or existing workouts', async () => {
    const h = await readHistory(STRONG);
    const before = syncStreaks(emptyData(), now);
    const once = addHistory(before, h, 'kg', now).data;
    const synced = syncStreaks(once, now);
    expect(synced.streak).toEqual(before.streak);
    expect(calculateStreak(synced, now).longest).toBe(calculateStreak(before, now).longest);
    expect(addHistory(once, h, 'kg', now)).toMatchObject({ added: 0 });
    expect(addHistory(once, h, 'kg', now).data.history).toEqual(once.history);
    const march = Date.parse('2026-03-05T12:00:00Z');
    expect(weeklyTraining(once.history, march).at(-1)).toMatchObject({ workouts: 2, sets: 4 });
  });
  it('stops on anything it cannot read instead of guessing', async () => {
    await expect(readHistory('a,b\n1,2')).rejects.toThrow('expected columns');
    await expect(readHistory(STRONG.replace('2026-03-04', '03/04/2026'))).rejects.toThrow(
      /Row 7.*date/,
    );
    await expect(readHistory(STRONG.replace('80.0', 'heavy'))).rejects.toThrow(/Row 3.*weight/);
    const future = await readHistory(STRONG.replaceAll('2026-03-04', '2027-03-04'));
    expect(() => addHistory(emptyData(), future, 'kg', now)).toThrow('future');
  });
  it('reads clear dates only', () => {
    expect(readTime('5 Jan 2026, 07:05')).toBe('2026-01-05T07:05:00');
    expect(readTime('Jan 5, 2026, 12:05 AM')).toBe('2026-01-05T00:05:00');
    expect(readTime('2026-01-05')).toBe('2026-01-05T12:00:00');
    for (const bad of ['', '05.01.2026', '2026-02-30 10:00', '5 Foo 2026', '2026-01-05 25:00'])
      expect(readTime(bad)).toBeNull();
  });
  it('matches equipment before continuing an exercise', () => {
    expect(exerciseName('Squat (Barbell)')).toBe('Squat');
    expect(exerciseName('Squat (Smith Machine)')).toBe('Squat (Smith Machine)');
    expect(exerciseName('My Exercise')).toBe('My Exercise');
  });
  it('saves with a safety copy of the earlier data', async () => {
    const before = await loadData(noStorage, 'history-import');
    const h = await readHistory(STRONG);
    const { data } = await saveHistoryImport(before, h, 'kg', 'history-import');
    expect((await loadData(noStorage, 'history-import')).history.map((w) => w.id)).toEqual(
      data.history.map((w) => w.id),
    );
    const db = await openStore('history-import');
    const copies = await db.getAll('backups');
    db.close();
    expect(copies.at(-1)).toMatchObject({ kind: 'before-history-import', data: { history: [] } });
  });
});
