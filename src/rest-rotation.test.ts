import 'fake-indexeddb/auto';
import { expect, it } from 'vitest';
import {
  applyAutomaticSelection,
  automaticSelectionKey,
  configureCalendar,
  restRotationMessage,
  scheduledOccurrences,
  suggestWorkout,
} from './auto-selection';
import { createDatabaseBackup, restoreDatabaseBackup } from './backup';
import { chooseWeek, chooseWorkout } from './carousel-selection';
import { emptyData, parseData } from './data';
import { applyProgram } from './importing/saving';
import { parseProgram } from './importing/parser';
import { textDocument } from './importing/extraction';
import { activateProgram, currentProgram, rememberProgram } from './programs';
import { calculateStreak, syncStreaks } from './streak';
import { updateFreezes, type RestRange } from './streak-freeze';
import { calendarFixture, noon, savedSession } from '../tests/calendar-fixture';

const range = { start: '2026-11-23', end: '2026-11-29' };
function rested(d = calendarFixture(), dates = range, at = noon('2026-11-22')) {
  return {
    ...d,
    streak: {
      ...d.streak!,
      freezes: updateFreezes(d.streak?.freezes || [], { type: 'save', range: dates }, at),
    },
  };
}
function imported(source: string) {
  return syncStreaks(
    applyProgram(emptyData(), parseProgram(textDocument(source)), true),
    noon('2026-11-22'),
  );
}

it('pauses a Week 2 program, restarts Day 1 on Tuesday, then resumes normal Week 2', () => {
  const before = applyAutomaticSelection(calendarFixture(), noon('2026-11-21'));
  const d = rested(before);
  expect(before.rotationWeek).toBe(2);
  expect(suggestWorkout(d, noon('2026-11-25'))).toBeNull();
  expect(applyAutomaticSelection(d, noon('2026-11-29'))).toBe(d);
  expect(restRotationMessage(d, noon('2026-11-29'))).toContain('Automatic rotation paused');
  const resume = noon('2026-11-30');
  const bench = currentProgram(d)!.program!.workouts.find(
    (w) => w.week === 1 && w.name === 'Bench Day',
  )!;
  expect(suggestWorkout(d, resume)).toMatchObject({
    week: 1,
    templateId: bench.id,
    date: '2026-12-01',
    kind: 'NEXT WORKOUT',
  });
  expect(suggestWorkout(d, noon('2026-12-03'))).toMatchObject({
    week: 1,
    templateId: bench.id,
    kind: 'CATCH-UP WORKOUT',
  });
  d.history.push(savedSession(d, 1, 'Tuesday', '2026-12-01'));
  expect(suggestWorkout(d, noon('2026-12-03'))).toMatchObject({
    week: 1,
    date: '2026-12-03',
    kind: "TODAY'S WORKOUT",
  });
  expect(scheduledOccurrences(d, noon('2026-12-08')).every((s) => s.date > '2026-11-29')).toBe(
    true,
  );
  expect(suggestWorkout(d, noon('2026-12-08'))).toMatchObject({ week: 2, date: '2026-12-08' });
  const next = applyAutomaticSelection(d, resume, []);
  expect(currentProgram(next)!.calendar).toEqual(currentProgram(d)!.calendar);
  expect(next.history).toEqual(d.history);
  expect(next.streak).toEqual(d.streak);
  expect(calculateStreak(next, resume)).toEqual(calculateStreak(d, resume));
  expect(restRotationMessage(next, resume)).toBe('Rest complete · Starting Week 1');
});

it('uses the first scheduled workout for a one-week program even after a midweek rest ends', () => {
  const d = rested(
    imported('Program: Two days\nTuesday: Squat day\n- Squat 3x5\nThursday: Row day\n- Row 3x8'),
    { start: '2026-11-23', end: '2026-11-25' },
  );
  const next = suggestWorkout(d, noon('2026-11-26'))!;
  expect(next).toMatchObject({ week: 1, date: '2026-12-01' });
  expect(d.trainingProgram!.workouts.find((w) => w.id === next.templateId)!.name).toBe('Squat day');
  expect(suggestWorkout(d, noon('2026-12-10'))).toMatchObject({ week: 1, date: '2026-12-10' });
});

it('handles consecutive periods, retroactive rest, and cancellation or extension using the latest saved dates', () => {
  const d = rested(calendarFixture(), range, noon('2026-11-29'));
  const now = noon('2026-11-30');
  const first = d.streak!.freezes![0];
  expect(suggestWorkout(d, now)).toMatchObject({ week: 1, date: '2026-12-01' });
  const extended = structuredClone(d);
  extended.streak!.freezes = updateFreezes(
    extended.streak!.freezes!,
    { type: 'save', id: first.id, range: { ...range, end: '2026-12-06' } },
    now,
  );
  expect(automaticSelectionKey(extended, now)).not.toBe(automaticSelectionKey(d, now));
  expect(suggestWorkout(extended, now)).toBeNull();
  expect(suggestWorkout(extended, noon('2026-12-07'))).toMatchObject({
    week: 1,
    date: '2026-12-08',
  });
  const adjacent = rested(d, { start: '2026-11-30', end: '2026-12-06' }, now);
  expect(suggestWorkout(adjacent, now)).toBeNull();
  expect(suggestWorkout(adjacent, noon('2026-12-07'))).toMatchObject({
    week: 1,
    date: '2026-12-08',
  });
  d.streak!.freezes = updateFreezes(d.streak!.freezes!, { type: 'cancel', id: first.id }, now);
  expect(suggestWorkout(d, noon('2026-12-01'))).toMatchObject({ week: 2, date: '2026-12-01' });
});

it('uses Vienna midnight at the end of the inclusive Sunday and during daylight saving', () => {
  for (const [dates, midnight, next] of [
    [range, '2026-11-29T23:00:00Z', '2026-12-01'],
    [{ start: '2026-03-23', end: '2026-03-29' }, '2026-03-29T22:00:00Z', '2026-03-31'],
  ] as [RestRange, string, string][]) {
    const instant = Date.parse(midnight);
    const d = rested(calendarFixture(), dates, instant - 1);
    expect(suggestWorkout(d, instant - 1)).toBeNull();
    expect(suggestWorkout(d, instant)).toMatchObject({ week: 1, date: next });
  }
});

it('leaves an active workout alone and ignores pre-return training as restart completion', () => {
  const d = rested();
  const saved = savedSession(d, 1, 'Tuesday', '2026-11-28');
  saved.scheduledFor = '2026-12-01';
  const { finished, ...active } = saved;
  const during = { ...d, active };
  expect(applyAutomaticSelection(during, noon('2026-12-01'))).toBe(during);
  expect(during.active).toEqual(active);
  d.history.push(saved);
  expect(suggestWorkout(d, noon('2026-12-01'))).toMatchObject({ week: 1, date: '2026-12-01' });
  expect(d.history[0]).toEqual({ ...active, finished });
});

it('derives the selected program’s calendar independently and survives refresh and database restore', async () => {
  let d = rested();
  const firstId = d.activeProgramId!;
  const other = imported('Program: Friday schedule\nFriday: Push\n- Press 2x5').programs!.find(
    (p) => p.program,
  )!;
  d = { ...d, programs: [...d.programs!, other] };
  const now = noon('2026-11-30');
  const a = applyAutomaticSelection(d, now);
  const b = applyAutomaticSelection(activateProgram(a, other.id), now);
  expect(suggestWorkout(b, now)).toMatchObject({ week: 1, date: '2026-12-04' });
  expect(b.programs!.find((p) => p.id === firstId)).toEqual(
    rememberProgram(structuredClone(a)).programs!.find((p) => p.id === firstId),
  );
  expect(suggestWorkout(activateProgram(b, firstId), now)).toMatchObject({
    week: 1,
    date: '2026-12-01',
  });
  const restored = await restoreDatabaseBackup(
    emptyData(),
    await createDatabaseBackup(b, 'rest-rotation-source'),
    true,
    'rest-rotation-dest',
  );
  expect(suggestWorkout(restored, now)).toEqual(suggestWorkout(b, now));
  expect(
    suggestWorkout(parseData(JSON.parse(JSON.stringify(restored))), noon('2026-12-11')),
  ).toMatchObject({ week: 1, date: '2026-12-11' });
});

it('resets a manual program once and retains manual browsing across restore and reopening', async () => {
  let d = calendarFixture();
  d = configureCalendar(d, { ...currentProgram(d)!.calendar!, enabled: false });
  d = rested(chooseWeek(d, 2));
  const now = noon('2026-11-30');
  const restarted = applyAutomaticSelection(d, now);
  expect(restarted.rotationWeek).toBe(1);
  expect(suggestWorkout(restarted, now)).toBeNull();
  const browsed = chooseWorkout(chooseWeek(restarted, 2), 3);
  expect(automaticSelectionKey(restarted, now)).toBe(automaticSelectionKey(browsed, now));
  const fresh = await restoreDatabaseBackup(
    emptyData(),
    await createDatabaseBackup(browsed, 'rest-manual-source'),
    true,
    'rest-manual-dest',
  );
  expect(applyAutomaticSelection(fresh, noon('2026-12-01'))).toBe(fresh);
  expect(fresh.rotationWeek).toBe(2);
  expect(fresh.carouselWorkout).toBe(browsed.carouselWorkout);
});

it('restarts an imported program without weekday assignments on its first card', () => {
  const d = rested(
    imported(
      'Program: Open schedule\nWeek 1\nWorkout A\n- Squat 3x5\nWorkout B\n- Curl 2x8\nWeek 2\nWorkout C\n- Row 3x5',
    ),
  );
  const next = applyAutomaticSelection(chooseWeek(d, 2), noon('2026-11-30'));
  expect(next.rotationWeek).toBe(1);
  expect(next.carouselWorkout).toBe(d.trainingProgram!.workouts[0].slotId);
});

it('honors a later explicit calendar anchor until another confirmed rest ends', () => {
  const d = rested();
  const now = noon('2026-11-30');
  expect(suggestWorkout(d, now)?.week).toBe(1);
  const manual = configureCalendar(
    d,
    { ...currentProgram(d)!.calendar!, anchorDate: '2026-11-30', anchorWeek: 2 },
    now,
  );
  expect(suggestWorkout(manual, noon('2026-12-01'))?.week).toBe(2);
  expect(restRotationMessage(manual, now)).toBeNull();
  const again = rested(manual, { start: '2026-12-07', end: '2026-12-13' }, now);
  expect(suggestWorkout(again, noon('2026-12-15'))?.week).toBe(1);
});

it('restarts a three-week import using its weekday assignments and cycles through every week', () => {
  const program = imported(
    'Program: Three weeks\nWeek 1\nFriday: First lift\n- Squat 3x5\nWeek 2\nWednesday: Second lift\n- Press 2x8\nWeek 3\nSaturday: Third lift\n- Row 3x8',
  );
  const first = program.trainingProgram!.workouts[0];
  const d = rested(
    configureCalendar(program, {
      version: 1,
      enabled: true,
      anchorDate: '2026-11-23',
      anchorWeek: 3,
      days: { [first.id]: 2 },
    }),
  );
  for (const [date, week] of [
    ['2026-12-02', 1],
    ['2026-12-09', 2],
    ['2026-12-19', 3],
    ['2026-12-23', 1],
  ] as const)
    expect(suggestWorkout(d, noon(date))).toMatchObject({ date, week });
});

it('hides the return notice only after a performed workout finishes after the Vienna rest boundary', () => {
  const d = rested();
  const after = Date.parse('2026-11-29T23:10:00Z');
  const duringRest = {
    ...savedSession(d, 1, 'Tuesday', '2026-11-29'),
    started: Date.parse('2026-11-29T22:30:00Z'),
    finished: Date.parse('2026-11-29T22:59:59Z'),
  };
  const afterRest = {
    ...duringRest,
    id: 'real-return-workout',
    finished: Date.parse('2026-11-29T23:00:00Z'),
  };
  d.history = [duringRest, { ...afterRest, isTest: true }];
  expect(restRotationMessage(d, after)).toBe('Rest complete · Starting Week 1');
  d.history.push(afterRest);
  expect(restRotationMessage(d, after)).toBeNull();
  expect(restRotationMessage(parseData(JSON.parse(JSON.stringify(d))), after)).toBeNull();
  expect(suggestWorkout(d, after)).toMatchObject({ week: 1, date: '2026-12-01' });
});
