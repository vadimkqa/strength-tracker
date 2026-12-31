import { validDate } from './calendar';
import { normalizedWeight, weightValue } from './weight';

export interface BodyWeight {
  /** One entry per calendar day. */
  date: string;
  weight: string;
  updatedAt: number;
  /** Kept so an older backup cannot bring a removed entry back. */
  deleted?: true;
}
export function assertBodyWeights(value: unknown): asserts value is BodyWeight[] | undefined {
  if (value === undefined) return;
  if (
    !Array.isArray(value) ||
    new Set(value.map((b) => b?.date)).size !== value.length ||
    !value.every(
      (b: BodyWeight) =>
        b &&
        validDate(b.date) &&
        typeof b.weight === 'string' &&
        normalizedWeight(b.weight) === b.weight &&
        weightValue(b.weight)! > 0 &&
        Number.isFinite(b.updatedAt) &&
        (b.deleted === undefined || b.deleted === true),
    )
  )
    throw Error('Invalid body weight entries. Original data has been preserved.');
}
const byDate = (a: BodyWeight, b: BodyWeight) => a.date.localeCompare(b.date);
export function setBodyWeight(
  entries: BodyWeight[] = [],
  date: string,
  weight: string | null,
  now = Date.now(),
): BodyWeight[] {
  const old = entries.find((b) => b.date === date);
  const updatedAt = Math.max(now, (old?.updatedAt ?? 0) + 1);
  if (weight === null)
    return entries.map((b) => (b === old ? { ...b, updatedAt, deleted: true as const } : b));
  const value = normalizedWeight(weight);
  if (value === null || !(weightValue(value)! > 0) || weightValue(value)! > 1500)
    throw Error('Enter a body weight above 0, with up to 3 decimal places.');
  return [...entries.filter((b) => b !== old), { date, weight: value, updatedAt }].sort(byDate);
}
/** The newest edit of each day wins, whichever side it is on. */
export function mergeBodyWeights(a?: BodyWeight[], b?: BodyWeight[]): BodyWeight[] | undefined {
  if (!a && !b) return undefined;
  const days = new Map<string, BodyWeight>();
  for (const entry of [...(b || []), ...(a || [])]) {
    const old = days.get(entry.date);
    if (!old || entry.updatedAt >= old.updatedAt) days.set(entry.date, entry);
  }
  return [...days.values()].sort(byDate);
}
export const visibleBodyWeights = (entries: BodyWeight[] = []) => entries.filter((b) => !b.deleted);
