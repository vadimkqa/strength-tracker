import { trainingZone } from './settings';
import { validateEquipment } from './equipment';
import { localDate, validDate } from './calendar';
import { parseData, openStore, type Data, type Workout } from './data';
import { syncStreaks } from './streak';
import { previousPerformance } from './performance';
import { normalizedWeight } from './weight';
import { validLog } from './controller';

const clocks = new Map<string, Intl.DateTimeFormat>();
function clock(ms: number) {
  const timeZone = trainingZone();
  if (!clocks.has(timeZone))
    clocks.set(
      timeZone,
      new Intl.DateTimeFormat('en-GB', {
        timeZone,
        hourCycle: 'h23',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }),
    );
  return clocks.get(timeZone)!.format(ms);
}
export const wall = (ms: number) => localDate(ms, trainingZone()) + 'T' + clock(ms);
export function instant(value: string, prior: number) {
  const [date, time] = value.split('T');
  if (!validDate(date) || !/^\d\d:\d\d(:\d\d)?$/.test(time || ''))
    throw Error('Enter a valid date and time.');
  const label = time.length === 5 ? value + ':00' : value;
  if (wall(prior) === label) return prior;
  const utc = Date.parse(label + 'Z');
  // Try every real UTC offset. Round-trip to reject missing or repeated daylight-saving times.
  const candidates = Array.from({ length: 105 }, (_, i) => utc - (i - 48) * 900_000).filter(
    (t) => Number.isFinite(t) && wall(t) === label,
  );
  if (candidates.length !== 1)
    throw Error(
      'This time is missing or ambiguous where you train. Choose another time or enter the elapsed duration.',
    );
  return candidates[0];
}
export function correct(data: Data, source: Workout, draft: Workout, now = Date.now()) {
  const old = data.history.filter((w) => w.id === source.id);
  if (
    old.length !== 1 ||
    JSON.stringify(old[0]) !== JSON.stringify(source) ||
    draft.id !== source.id
  )
    throw Error('Workout changed. Reopen the summary.');
  const w = structuredClone(draft);
  if (
    !Number.isFinite(w.started) ||
    !Number.isFinite(w.finished) ||
    w.finished! <= w.started ||
    w.finished! > now ||
    !validDate(localDate(w.started, trainingZone()))
  )
    throw Error('End must be after start and no later than now.');
  w.savedAt = source.savedAt ?? source.finished;
  w.editedAt = Math.max(now, (source.editedAt ?? 0) + 1);
  w.exercises.forEach((e, i) => {
    const prior = source.exercises[i];
    if (JSON.stringify(prior.sets) === JSON.stringify(e.sets)) return;
    delete e.progressionEffort;
    for (const [j, s] of e.sets.entries()) {
      const original = s.id ? prior.sets.find((row) => row.id === s.id) : prior.sets[j];
      if (JSON.stringify(original) === JSON.stringify(s)) continue;
      const weight = normalizedWeight(s.weight);
      if (
        (s.done && !validLog(s)) ||
        (String(s.weight) !== '' && weight === null) ||
        (String(s.reps) !== '' &&
          (!/^\d+$/.test(String(s.reps)) || !Number.isSafeInteger(Number(s.reps))))
      )
        throw Error(
          'Check ' +
            e.name +
            ' weights and whole reps. Completed sets need weight and positive reps.',
        );
      if (weight !== null) s.weight = weight;
      if (s.done && !s.skipped && !s.needsLogging) e.skipped = false;
    }
  });
  const history = data.history
    .map((x) => (x.id === w.id ? w : x))
    .sort((a, b) => b.started - a.started);
  let active = data.active;
  if (active) {
    active = structuredClone(active);
    const earlier = history.filter((h) => h.finished! <= active!.started);
    for (const e of active.exercises)
      e.previousPerformance = previousPerformance(active, e, earlier);
  }
  const next = { ...data, history, active };
  validateEquipment(next);
  return syncStreaks(next, now);
}
export async function saveCorrection(data: Data, source: Workout, draft: Workout, name?: string) {
  const next = correct(data, source, draft);
  const db = await openStore(name);
  try {
    const tx = db.transaction(['state', 'backups'], 'readwrite');
    const state = tx.objectStore('state');
    const stored = await state.get('current');
    if (!stored || JSON.stringify(parseData(stored)) !== JSON.stringify(parseData(data))) {
      await tx.done;
      throw Error('Saved data changed. Reload before editing.');
    }
    await Promise.all([
      tx
        .objectStore('backups')
        .add({ kind: 'before-workout-edit', data: stored, created: Date.now() }),
      state.put(next, 'current'),
      tx.done,
    ]);
    return next;
  } finally {
    db.close();
  }
}
