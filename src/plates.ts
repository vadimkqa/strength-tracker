import { weightUnit } from './settings';

const PLATES = { kg: [25, 20, 15, 10, 5, 2.5, 1.25], lb: [45, 35, 25, 10, 5, 2.5] };
export const barWeight = () => (weightUnit() === 'lb' ? 45 : 20);

/** Only lifts normally loaded on a straight Olympic bar; anything else gets no plate guide. */
export function usesBarbell(name: string) {
  return (
    /\b(barbell|bench press|squat|deadlift|overhead press|romanian|rdl)\b/i.test(name) &&
    !/dumbbell|\bdb\b|smith|machine|cable|hammer|hack|goblet|split|bulgarian|kettlebell|trap bar|ez/i.test(
      name,
    )
  );
}
/** Plates for each side, or null when the weight cannot be loaded exactly. */
export function platesPerSide(weight: number): number[] | null {
  // Integer grams avoid floating-point remainders.
  let side = Math.round((weight - barWeight()) * 500);
  if (!Number.isFinite(side) || side < 0 || side > 500_000) return null;
  const used: number[] = [];
  for (const plate of PLATES[weightUnit()])
    while (side >= plate * 1000) {
      used.push(plate);
      side -= plate * 1000;
    }
  return side ? null : used;
}
