import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { applyAutomaticSelection } from './auto-selection';
import { mergeBodyWeights, setBodyWeight, visibleBodyWeights } from './body-weight';
import { calendarWeek } from './calendar';
import { instant, wall } from './corrections';
import { createWorkout, emptyData, mergeBackup, parseData, type Data } from './data';
import { EXERCISES, findExercise, searchLibrary } from './exercise-library';
import { programProblems, assertProgram } from './importing/model';
import { applyProgram } from './importing/saving';
import { muscleWeek } from './muscle-week';
import { platesPerSide } from './plates';
import { migratePrograms } from './programs';
import { progressionSuggestion } from './progression';
import { applySettings, suggestedUnit, trainingZone, weightUnit } from './settings';
import { needsSetup, setUp } from './setup';
import { workoutsCsv } from './spreadsheet';
import { matchingPlans, STARTER_PLANS, starterProgram } from './starter-plans';
import { calculateStreak, syncStreaks } from './streak';

const fresh = () => syncStreaks(migratePrograms(emptyData()), Date.parse('2026-03-04T12:00Z'));
const US = { unit: 'lb', timeZone: 'America/New_York', plan: STARTER_PLANS[1] } as const;
const at = Date.parse('2026-03-04T12:00Z');
/** Log every set of the plan's first workout. */
function trained(d: Data, finished: number, weight: string, reps: string, key?: string): Data {
  const id = key || d.trainingProgram!.workouts[0].id;
  const w = createWorkout(id, 'heavy', d.plan, finished - 3_600_000, d.history);
  w.programId = d.activeProgramId;
  w.finished = finished;
  for (const e of w.exercises)
    for (const s of e.sets) Object.assign(s, { weight, reps, done: true, skipped: false });
  return { ...d, history: [w, ...d.history] };
}
afterEach(() => applySettings({}));

describe('first setup', () => {
  it('is offered only on an untouched install', () => {
    const d = fresh();
    expect(needsSetup(d)).toBe(true);
    expect(needsSetup(trained(d, at, '100', '5', 'Tuesday · Bench focus'))).toBe(false);
    const edited = structuredClone(d);
    edited.plan['Tuesday · Bench focus'][0][1] = 5;
    expect(needsSetup(edited)).toBe(false);
    expect(
      needsSetup({ ...d, settings: { version: 1, unit: 'kg', timeZone: 'Europe/Vienna' } }),
    ).toBe(false);
    expect(needsSetup(applyProgram(d, starterProgram(STARTER_PLANS[0]), true))).toBe(false);
  });
  it('cannot run over existing training', () => {
    const d = trained(fresh(), at, '100', '5', 'Tuesday · Bench focus');
    expect(() => setUp(d, US)).toThrow('already set up');
  });
  it('starts the chosen plan in the chosen unit and time zone', () => {
    const d = parseData(syncStreaks(setUp(fresh(), US, at), at));
    expect(d.programs!.map((p) => p.name)).toEqual(['Full Body, 3 days']);
    expect(d.streak!.timeZone).toBe('America/New_York');
    expect([trainingZone(), weightUnit()]).toEqual(['America/New_York', 'lb']);
    // Wednesday 4 March opens the Wednesday workout.
    expect(applyAutomaticSelection(d, at).carouselWorkout).toBe('full-body-3-2');
    expect(needsSetup(d)).toBe(false);
  });
  it('credits a late session to the day where the person trains', () => {
    const late = Date.parse('2026-03-09T01:00Z'); // Sunday 9 pm in New York, Monday in Vienna.
    const d = syncStreaks(trained(setUp(fresh(), US, at), late, '100', '8'), late);
    expect(calendarWeek(late, trainingZone())).toBe('2026-03-02');
    expect(calculateStreak(d, late).longest).toBeGreaterThanOrEqual(0);
    expect(wall(late)).toBe('2026-03-08T21:00:00');
    expect(instant('2026-03-08T20:30', late)).toBe(late - 1_800_000);
    // 2:30 does not exist on this date: clocks jump from 2:00 to 3:00.
    expect(() => instant('2026-03-08T02:30', late)).toThrow('missing or ambiguous');
  });
  it('proposes pounds only where they are the everyday unit', () => {
    expect(['en-US', 'en-GB', 'de-AT', 'es-US'].map(suggestedUnit)).toEqual([
      'lb',
      'kg',
      'kg',
      'lb',
    ]);
  });
});

describe('existing data keeps its meaning', () => {
  it('reads data without settings as kilograms on Vienna days', () => {
    applySettings({ settings: { version: 1, unit: 'lb', timeZone: 'Asia/Tokyo' } });
    const d = syncStreaks(migratePrograms(emptyData()), at, 'Asia/Tokyo');
    expect(d.streak!.timeZone).toBe('Europe/Vienna');
    expect([trainingZone(), weightUnit()]).toEqual(['Europe/Vienna', 'kg']);
    expect('settings' in d).toBe(false);
  });
  it('restores an older backup onto a newly set up phone without changing its units', () => {
    const old = trained(fresh(), at, '100', '5', 'Tuesday · Bench focus');
    const next = mergeBackup(setUp(fresh(), US, at), parseData(structuredClone(old)));
    expect(next.settings).toBeUndefined();
    expect(next.history).toEqual(old.history);
    expect(next.streak!.timeZone).toBe('Europe/Vienna');
  });
  it('refuses to mix kilograms and pounds and changes nothing', () => {
    const pounds = trained(setUp(fresh(), US, at), at, '100', '8'),
      kilos = trained(fresh(), at, '100', '5', 'Tuesday · Bench focus');
    const before = structuredClone(kilos);
    expect(() => mergeBackup(kilos, pounds)).toThrow('uses lb');
    expect(kilos).toEqual(before);
  });
  it('never mixes units when only body weight was logged', () => {
    const pounds = {
      ...setUp(fresh(), US, at),
      bodyWeights: setBodyWeight(undefined, '2026-03-04', '180', 1),
    };
    const kilos = trained(fresh(), at, '100', '5', 'Tuesday · Bench focus');
    expect(() => mergeBackup(pounds, kilos)).toThrow('uses kg');
    expect(() => mergeBackup(kilos, pounds)).toThrow('uses lb');
  });
  it('rejects damaged settings', () => {
    expect(() =>
      parseData({ ...emptyData(), settings: { version: 1, unit: 'st', timeZone: 'UTC' } }),
    ).toThrow('Invalid unit');
  });
});

describe('pounds', () => {
  it('loads a 45 lb bar and proposes gym-sized steps', () => {
    applySettings({ settings: { version: 1, unit: 'lb', timeZone: 'UTC' } });
    expect(platesPerSide(225)).toEqual([45, 45]);
    expect(platesPerSide(100)).toEqual([25, 2.5]);
    applySettings({});
    expect(platesPerSide(100)).toEqual([25, 15]);
  });
  it('suggests adding weight after two sessions at the top of the range', () => {
    let d = setUp(fresh(), US, at);
    for (const [i, day] of ['2026-03-09', '2026-03-16'].entries())
      d = trained(d, Date.parse(`${day}T18:00Z`) + i, '100', '10');
    applySettings(d);
    const w = createWorkout(
      d.trainingProgram!.workouts[0].id,
      'heavy',
      d.plan,
      Date.parse('2026-03-23T18:00Z'),
      d.history,
    );
    w.programId = d.activeProgramId;
    const suggestion = progressionSuggestion(w, w.exercises[0], d.history);
    expect(suggestion.action).toBe('weight');
    expect(suggestion.targets[0].weight).toBe('105');
  });
});

describe('starter plans and library', () => {
  it('are valid programs whose every exercise has a guide', () => {
    for (const plan of STARTER_PLANS) {
      const p = starterProgram(plan);
      assertProgram(p);
      expect(programProblems(p)).toEqual([]);
      expect(plan.weekdays).toHaveLength(plan.days.length);
      for (const e of p.workouts.flatMap((w) => w.exercises))
        expect(findExercise(e.name), e.name).toBeTruthy();
    }
    expect(matchingPlans('gym', 4)[0].id).toBe('upper-lower-4');
  });
  it('keeps one meaning per name', () => {
    const names = EXERCISES.flatMap((e) => [e.name, ...e.aliases]).map((n) => n.toLowerCase());
    expect(names.filter((n, i) => names.indexOf(n) !== i)).toEqual([]);
    for (const e of EXERCISES) expect(e.steps).toHaveLength(3);
  });
  it('finds exact names and aliases, never a guess', () => {
    expect(findExercise('  lat PULL down ')?.name).toBe('Lat Pulldown');
    expect(findExercise('Sumo Deadlift')).toBeUndefined();
    expect(searchLibrary('dumb press', 'Chest').map((e) => e.name)).toContain(
      'Dumbbell Bench Press',
    );
  });
});

it('counts weekly sets per muscle with helpers as half sets', () => {
  const d = trained(setUp(fresh(), US, at), at, '100', '8');
  applySettings(d);
  const sets = Object.fromEntries(
    muscleWeek(d.history, at + 1).sets.map((s) => [s.muscle, s.sets]),
  );
  // Squat 3, Bench 3, Row 3, Lateral Raise 2, Calf Raise 2.
  expect(sets).toMatchObject({ Quads: 3, Chest: 3, Triceps: 1.5, Shoulders: 3.5, Calves: 2 });
  expect(muscleWeek(d.history, at + 1, 1).sets.every((s) => s.sets === 0)).toBe(true);
});

describe('body weight', () => {
  it('keeps one entry a day and does not revive a deleted one from a backup', () => {
    const old = setBodyWeight(undefined, '2026-03-01', '80,5', 1);
    expect(setBodyWeight(old, '2026-03-01', '81', 2)).toHaveLength(1);
    const removed = setBodyWeight(old, '2026-03-01', null, 3);
    expect(visibleBodyWeights(mergeBodyWeights(removed, old))).toEqual([]);
    expect(visibleBodyWeights(mergeBodyWeights(old, removed))).toEqual([]);
    expect(() => setBodyWeight(old, '2026-03-02', 'abc')).toThrow('Enter a body weight');
  });
  it('survives a backup merge', () => {
    const d = { ...emptyData(), bodyWeights: setBodyWeight(undefined, '2026-03-01', '80', 1) };
    expect(mergeBackup(emptyData(), parseData(d)).bodyWeights).toEqual(d.bodyWeights);
  });
});

it('exports logged sets to a spreadsheet without letting names run as formulas', () => {
  const d = trained(setUp(fresh(), US, at), at, '100', '8');
  d.history[0].exercises[0].name = '=HYPERLINK("x"), a';
  d.history[0].exercises[0].sets[0].done = false;
  applySettings(d);
  const lines = workoutsCsv(d).trim().split('\r\n');
  expect(lines[0]).toContain('Date,Workout,Exercise');
  expect(lines[1]).toBe('2026-03-04,Full Body A,"\'=HYPERLINK(""x""), a",,2,100,lb,8,');
  expect(lines).toHaveLength(1 + 2 + 3 + 3 + 2 + 2);
});
