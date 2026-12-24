export const BAR_KG = 20;
const PLATES = [25, 20, 15, 10, 5, 2.5, 1.25];

/** Only lifts normally loaded on a straight 20 kg bar; anything else gets no plate guide. */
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
  let side = Math.round((weight - BAR_KG) * 500);
  if (!Number.isFinite(side) || side < 0 || side > 500_000) return null;
  const used: number[] = [];
  for (const plate of PLATES)
    while (side >= plate * 1000) {
      used.push(plate);
      side -= plate * 1000;
    }
  return side ? null : used;
}
