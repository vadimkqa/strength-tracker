import { validTimeZone } from './calendar';

export type Unit = 'kg' | 'lb';
/** Chosen once at first setup. Weights are stored in this unit and never converted. */
export interface AppSettings {
  version: 1;
  unit: Unit;
  timeZone: string;
}
/** Data without settings predates the setup screen: kilograms and Vienna calendar days. */
export const STREAK_TIME_ZONE = 'Europe/Vienna';
let current: Pick<AppSettings, 'unit' | 'timeZone'> = { unit: 'kg', timeZone: STREAK_TIME_ZONE };

/** Calendar and weight helpers follow the open data; call whenever that data changes. */
export function applySettings(data: { settings?: AppSettings }) {
  current = data.settings ?? { unit: 'kg', timeZone: STREAK_TIME_ZONE };
}
export const trainingZone = () => current.timeZone;
export const weightUnit = () => current.unit;

export function assertSettings(value: unknown): asserts value is AppSettings | undefined {
  if (value === undefined) return;
  const s = value as AppSettings;
  if (
    !s ||
    s.version !== 1 ||
    !['kg', 'lb'].includes(s.unit) ||
    typeof s.timeZone !== 'string' ||
    !validTimeZone(s.timeZone)
  )
    throw Error('Invalid unit or time zone settings. Original data has been preserved.');
}
/** Pounds are everyday gym weights only in these regions. */
export const suggestedUnit = (language = navigator.language): Unit =>
  /-(US|LR|MM)\b/i.test(language) ? 'lb' : 'kg';
export const deviceTimeZone = () => {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return zone && validTimeZone(zone) ? zone : 'UTC';
};

type Training = { settings?: AppSettings; history: unknown[]; active: unknown };
const trained = (d: Training) => d.history.length > 0 || !!d.active;
/** Restoring onto an empty app adopts the backup's settings; otherwise units must agree. */
export function mergeSettings(resident: Training, incoming: Training): AppSettings | undefined {
  if (!trained(resident)) return incoming.settings;
  const here = resident.settings?.unit ?? 'kg',
    there = incoming.settings?.unit ?? 'kg';
  if (trained(incoming) && here !== there)
    throw Error(
      `This backup uses ${there}, but your workouts here use ${here}. Restore it on a fresh install instead.`,
    );
  return resident.settings;
}
