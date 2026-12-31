import { validDate } from './calendar';
import { wall } from './corrections';
import { IMPORTED, openStore, type Data, type Workout } from './data';
import { exerciseIdentity } from './equipment';
import { findExercise } from './exercise-library';
import { parseCSV } from './importing/extraction';
import type { Unit } from './settings';
import { normalizedWeight, weightValue } from './weight';

export const MAX_HISTORY_BYTES = 20_000_000;
interface ImportedSet {
  exercise: string;
  weight: number;
  reps: number;
}
interface ImportedWorkout {
  /** Local date and time as written in the file. */
  start: string;
  title: string;
  /** Null when the file has no usable length. */
  minutes: number | null;
  notes: string;
  sets: ImportedSet[];
}
export interface ImportedHistory {
  /** Null when the file does not say; the person must choose. */
  unit: Unit | null;
  workouts: ImportedWorkout[];
  sets: number;
  warmups: number;
  /** Timed, distance or empty sets: this app records weight and reps. */
  unsupported: number;
}

const heading = (text: string) =>
  text
    .replace(/^\ufeff/, '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
/** Only unambiguous dates. 03/04/2025 means different days in different countries. */
export function readTime(text: string): string | null {
  const value = text.trim();
  let year = '',
    month = '',
    day = '',
    rest = '';
  const iso = /^(\d{4})-(\d{2})-(\d{2})(?:[T ]+(.*))?$/.exec(value);
  const words = /^(\d{1,2}) ([a-z]{3})[a-z]*\.? (\d{4})(?:,? +(.*))?$/i.exec(value);
  const us = /^([a-z]{3})[a-z]*\.? (\d{1,2}), (\d{4})(?:,? +(.*))?$/i.exec(value);
  if (iso) [, year, month, day, rest] = iso;
  else {
    const name = words ? words[2] : us?.[1];
    if (!name) return null;
    [year, day, rest] = words ? [words[3], words[1], words[4]] : [us![3], us![2], us![4]];
    month = String(MONTHS.indexOf(name.toLowerCase()) + 1);
  }
  const date = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  if (!validDate(date)) return null;
  const time = /^(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?\s*([ap]m)?$/i.exec(rest || '12:00');
  if (!time) return null;
  let hour = Number(time[1]);
  if (time[4]) {
    if (hour < 1 || hour > 12) return null;
    hour = (hour % 12) + (time[4].toLowerCase() === 'pm' ? 12 : 0);
  }
  if (hour > 23 || Number(time[2]) > 59 || Number(time[3] || 0) > 59) return null;
  return `${date}T${String(hour).padStart(2, '0')}:${time[2]}:${time[3] || '00'}`;
}
function readMinutes(text: string): number | null {
  const value = text.trim().toLowerCase();
  const parts = /^(?:(\d+)\s*h)?\s*(?:(\d+)\s*m(?:in)?)?\s*(?:(\d+)\s*s)?$/.exec(value);
  if (!value || !parts) return null;
  const minutes =
    Number(parts[1] || 0) * 60 + Number(parts[2] || 0) + Math.round(Number(parts[3] || 0) / 60);
  return minutes || null;
}
/** Null for blank or unreadable numbers. Both 82.5 and 82,5 are common. */
const readNumber = (text: string) => {
  const value = text.trim().replace(',', '.');
  return /^\d+(\.\d+)?$/.test(value) ? Number(value) : null;
};
const readUnit = (text: string): Unit | null =>
  /^kgs?$/i.test(text.trim()) ? 'kg' : /^lbs?$/i.test(text.trim()) ? 'lb' : null;

/** Read a set-by-set export from Strong, Hevy or an app with the same columns. */
export async function readHistory(text: string): Promise<ImportedHistory> {
  const [first = [], ...rows] = await parseCSV(text);
  const headings = first.map(heading);
  const column = (...names: string[]) => names.map((n) => headings.indexOf(n)).find((i) => i >= 0);
  const date = column('start_time', 'date'),
    exercise = column('exercise_title', 'exercise_name'),
    reps = column('reps'),
    weight = column('weight_kg', 'weight_lbs', 'weight_lb', 'weight');
  if (date === undefined || exercise === undefined || reps === undefined || weight === undefined)
    throw Error(
      'This file does not have the expected columns. Choose the CSV file that Strong or Hevy exports.',
    );
  const title = column('title', 'workout_name'),
    end = column('end_time'),
    duration = column('duration'),
    kind = column('set_type', 'set_order'),
    unitColumn = column('weight_unit'),
    notes = column('description', 'workout_notes');
  let unit: Unit | null =
    headings[weight] === 'weight' ? null : readUnit(headings[weight].slice(7));
  const result: ImportedHistory = { unit, workouts: [], sets: 0, warmups: 0, unsupported: 0 };
  const workouts = new Map<string, ImportedWorkout>();
  rows.forEach((row, index) => {
    const at = (i: number | undefined) => (i === undefined ? '' : (row[i] ?? '').trim());
    const type = at(kind).toLowerCase();
    // Strong writes notes and rest periods as rows between the sets.
    if (/^(note|rest timer)$/.test(type)) return;
    const fail = (what: string) => {
      throw Error(`Row ${index + 2}: ${what} Nothing was imported.`);
    };
    if (!at(exercise)) fail('The exercise name is missing.');
    const start = readTime(at(date));
    if (!start) return fail(`The date “${at(date).slice(0, 40)}” cannot be read.`);
    if (/^(w|warm.?up)$/.test(type)) {
      result.warmups++;
      return;
    }
    const count = readNumber(at(reps)),
      load = at(weight) === '' ? 0 : readNumber(at(weight));
    if (load === null) return fail(`The weight “${at(weight).slice(0, 40)}” cannot be read.`);
    if (!count || !Number.isInteger(count)) {
      result.unsupported++;
      return;
    }
    if (unitColumn !== undefined && at(unitColumn)) {
      const written = readUnit(at(unitColumn));
      if (!written) fail(`The unit “${at(unitColumn).slice(0, 20)}” is not kg or lb.`);
      if (unit && written !== unit) fail('The file mixes kilograms and pounds.');
      unit = written;
    }
    const name = at(title) || 'Workout',
      key = JSON.stringify([start, name]);
    let workout = workouts.get(key);
    if (!workout) {
      const finish = readTime(at(end));
      const length = finish
        ? Math.round((Date.parse(finish + 'Z') - Date.parse(start + 'Z')) / 60_000)
        : readMinutes(at(duration));
      workout = {
        start,
        title: name,
        minutes: length && length > 0 && length <= 24 * 60 ? length : null,
        notes: at(notes),
        sets: [],
      };
      workouts.set(key, workout);
    }
    workout.sets.push({ exercise: at(exercise), weight: load, reps: count });
    result.sets++;
  });
  result.unit = unit;
  result.workouts = [...workouts.values()].sort((a, b) => a.start.localeCompare(b.start));
  if (!result.sets) throw Error('No sets with weight and reps were found in this file.');
  return result;
}

/** “Squat (Barbell)” continues this app’s Squat; other equipment stays a separate exercise. */
export function exerciseName(name: string) {
  const gear = /\(([^)]*)\)\s*$/.exec(name)?.[1].trim().toLowerCase();
  const known = findExercise(name);
  return known && (!gear || gear === known.gear.toLowerCase()) ? known.name : name;
}
const POUND = 0.45359237;
function convert(weight: number, from: Unit, to: Unit) {
  const factor = from === to ? 1 : from === 'lb' ? POUND : 1 / POUND;
  const digits = from === to ? 3 : 2;
  const text = normalizedWeight((weight * factor).toFixed(digits));
  if (text === null || weightValue(text) === null) throw Error('A weight is too large to import.');
  return text;
}
/** The moment a wall clock showed this time. Clock changes shift it by at most an hour. */
function moment(start: string) {
  const target = Date.parse(start + 'Z');
  let guess = target;
  for (let i = 0; i < 2; i++) guess += target - Date.parse(wall(guess) + 'Z');
  return guess;
}
/** Adds workouts that are not here yet. Existing workouts, plans and streaks are untouched. */
export function addHistory(data: Data, source: ImportedHistory, from: Unit, now = Date.now()) {
  const to = data.settings?.unit ?? 'kg';
  if (source.unit && source.unit !== from) throw Error('The unit does not match the file.');
  const known = new Set(data.history.map((w) => w.id));
  const added: Workout[] = [];
  for (const w of source.workouts) {
    const id = `${IMPORTED}${w.start}:${w.title}`;
    if (known.has(id) || data.active?.id === id) continue;
    const started = moment(w.start);
    // A finish is required everywhere. One minute marks an unknown length without inventing one.
    const finished = started + (w.minutes ?? 1) * 60_000;
    if (finished > now) throw Error(`“${w.title}” on ${w.start.slice(0, 10)} is in the future.`);
    const exercises: Workout['exercises'] = [];
    for (const s of w.sets) {
      const name = exerciseName(s.exercise),
        key = exerciseIdentity(name);
      let exercise = exercises.find((e) => e.exerciseKey === key);
      if (!exercise) {
        exercise = { id: `e${exercises.length}`, name, exerciseKey: key, rest: null, sets: [] };
        exercises.push(exercise);
      }
      exercise.sets.push({
        id: `s${exercise.sets.length}`,
        weight: convert(s.weight, from, to),
        reps: String(s.reps),
        done: true,
      });
    }
    added.push({
      id,
      name: `${IMPORTED}${w.title}`,
      displayName: w.title,
      week: '',
      started,
      finished,
      savedAt: now,
      restEnd: null,
      restSeconds: null,
      // Streaks reward training done with this app's weekly goals, so old sessions never change them.
      streakExcluded: true,
      ...(w.notes ? { notes: w.notes } : {}),
      exercises,
    });
  }
  return {
    added: added.length,
    data: {
      ...data,
      history: [...data.history, ...added].sort((a, b) => b.started - a.started),
    } as Data,
  };
}
/** Saves the result together with a safety copy of the data before the import. */
export async function saveHistoryImport(
  current: Data,
  source: ImportedHistory,
  from: Unit,
  dbName?: string,
) {
  const result = addHistory(current, source, from);
  if (!result.added) return result;
  const db = await openStore(dbName);
  try {
    const tx = db.transaction(['state', 'backups'], 'readwrite');
    await Promise.all([
      tx
        .objectStore('backups')
        .add({ kind: 'before-history-import', data: current, created: Date.now() }),
      tx.objectStore('state').put(result.data, 'current'),
      tx.done,
    ]);
    return result;
  } finally {
    db.close();
  }
}
