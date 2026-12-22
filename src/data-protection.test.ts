import { expect, test, vi } from 'vitest';
import { createWorkout, emptyData, type Workout } from './data';
import {
  LAST_BACKUP_KEY,
  backupStatus,
  protectStorage,
  readLastBackup,
  restoreDeletedWorkout,
} from './data-protection';
import { syncStreaks } from './streak';

const DAY = 86_400_000,
  now = Date.parse('2026-07-15T12:00:00Z');
const workout = (id: string, daysAgo: number, extra: Partial<Workout> = {}): Workout => {
  const w = createWorkout('tuesday', 'heavy', emptyData().plan, now - daysAgo * DAY - 3_600_000);
  Object.assign(w.exercises[0].sets[0], { weight: '100', reps: '5', done: true });
  return { ...w, id, finished: now - daysAgo * DAY, ...extra };
};

test('reminds after four uncovered workouts or once one is a week old', () => {
  expect(backupStatus([], null, now)).toEqual({ unsaved: 0, due: false });
  expect(
    backupStatus(
      [1, 2, 3].map((d) => workout(`${d}`, d)),
      null,
      now,
    ),
  ).toEqual({
    unsaved: 3,
    due: false,
  });
  expect(
    backupStatus(
      [1, 2, 3, 4].map((d) => workout(`${d}`, d)),
      null,
      now,
    ).due,
  ).toBe(true);
  expect(backupStatus([workout('old', 7)], null, now)).toEqual({ unsaved: 1, due: true });
  expect(backupStatus([workout('old', 30)], now - DAY, now)).toEqual({ unsaved: 0, due: false });
});
test('an edit made after the backup counts as not backed up', () => {
  const edited = workout('a', 30, { savedAt: now - 30 * DAY, editedAt: now - 1000 });
  expect(backupStatus([edited], now - DAY, now)).toEqual({ unsaved: 1, due: false });
});
test('invalid, future and unreadable backup times are ignored', () => {
  const read = (value: string | null) =>
    readLastBackup({ getItem: (key) => (key === LAST_BACKUP_KEY ? value : null) }, now);
  expect(read(String(now - 1))).toBe(now - 1);
  for (const value of [null, '', 'nope', '-5', String(now + DAY)]) expect(read(value)).toBeNull();
  const blocked = {
    getItem: () => {
      throw Error('blocked');
    },
  };
  expect(readLastBackup(blocked, now)).toBeNull();
});
test('storage protection reports the browser decision and never throws', async () => {
  const persist = vi.fn(async () => true);
  expect(await protectStorage({ persisted: async () => true, persist })).toBe('persistent');
  expect(persist).not.toHaveBeenCalled();
  expect(await protectStorage({ persisted: async () => false, persist })).toBe('persistent');
  expect(await protectStorage({ persisted: async () => false, persist: async () => false })).toBe(
    'best-effort',
  );
  expect(await protectStorage({})).toBe('unknown');
  expect(await protectStorage({ persisted: () => Promise.reject(Error('no')), persist })).toBe(
    'unknown',
  );
});
test('undo restores the exact session, order, streaks and awards', () => {
  const before = syncStreaks(
    { ...emptyData(), history: [workout('c', 1), workout('b', 8), workout('a', 15)] },
    now,
    'UTC',
  );
  for (const target of before.history) {
    const removed = syncStreaks(
      { ...before, history: before.history.filter((w) => w !== target) },
      now,
    );
    expect(restoreDeletedWorkout(removed, target, now)).toEqual(before);
  }
});
test('undo keeps later changes and never duplicates a session already present', () => {
  const target = workout('a', 5),
    later = workout('new', 0);
  const d = { ...emptyData(), history: [later], restDefault: 90 };
  const next = restoreDeletedWorkout(d, target, now);
  expect(next.history.map((w) => w.id)).toEqual(['new', 'a']);
  expect(next.restDefault).toBe(90);
  expect(restoreDeletedWorkout(next, target, now)).toBe(next);
});
