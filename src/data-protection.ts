import type { Data, Workout } from './data';
import { syncStreaks } from './streak';

/** Device-local metadata, deliberately kept out of workout data, exports and backup merging. */
export const LAST_BACKUP_KEY = 'strength-tracker-last-backup';
const DAY = 86_400_000;
export const REMINDER_WORKOUTS = 4;
export const REMINDER_DAYS = 7;

export function readLastBackup(
  storage: Pick<Storage, 'getItem'> = localStorage,
  now = Date.now(),
): number | null {
  try {
    const at = Number(storage.getItem(LAST_BACKUP_KEY));
    // A future time (corrected clock) must not silence reminders.
    return Number.isSafeInteger(at) && at > 0 && at <= now ? at : null;
  } catch {
    return null;
  }
}
/** `at` is when the exported snapshot was read, so later changes still count as not backed up. */
export function writeLastBackup(at: number, storage: Pick<Storage, 'setItem'> = localStorage) {
  try {
    storage.setItem(LAST_BACKUP_KEY, String(at));
  } catch {
    // Losing this only means an earlier reminder; the backup file itself is unaffected.
  }
}
const changedAt = (w: Workout) =>
  Math.max(w.finished ?? w.started, w.savedAt ?? 0, w.editedAt ?? 0);
export function backupStatus(history: Workout[], lastBackup: number | null, now = Date.now()) {
  const times = history.map(changedAt).filter((at) => at > (lastBackup ?? -Infinity));
  const oldest = times.reduce((a, b) => Math.min(a, b), Infinity);
  return {
    unsaved: times.length,
    due: times.length >= REMINDER_WORKOUTS || now - oldest >= REMINDER_DAYS * DAY,
  };
}

export type StorageProtection = 'persistent' | 'best-effort' | 'unknown';
/** Ask the browser not to evict IndexedDB under storage pressure. Never blocks or fails the app. */
export async function protectStorage(
  storage: Partial<Pick<StorageManager, 'persist' | 'persisted'>> | undefined = navigator.storage,
): Promise<StorageProtection> {
  try {
    if (!storage?.persist || !storage.persisted) return 'unknown';
    return (await storage.persisted()) || (await storage.persist()) ? 'persistent' : 'best-effort';
  } catch {
    return 'unknown';
  }
}

/** Reinsert one deleted session, newest first, leaving everything changed since then untouched. */
export function restoreDeletedWorkout(data: Data, workout: Workout, now = Date.now()): Data {
  if (data.active?.id === workout.id || data.history.some((w) => w.id === workout.id)) return data;
  const index = data.history.findIndex((w) => w.started < workout.started);
  const history = [...data.history];
  history.splice(index < 0 ? history.length : index, 0, workout);
  return syncStreaks({ ...data, history }, now);
}
