import type { Data } from './data';
import { localDate } from './calendar';
import { equipmentName } from './equipment';
import { isNative, shareFile } from './native';
import { trainingZone, weightUnit } from './settings';
import { loggedSet } from './workout-results';
import { savedWorkoutName } from './workout-completion';

function cell(value: string | number | undefined) {
  let text = String(value ?? '');
  // Spreadsheet apps run text that starts like a formula; names can come from imported files.
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = "'" + text;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}
/** One row per logged set, oldest first. */
export function workoutsCsv(data: Data) {
  const rows: (string | number | undefined)[][] = [
    ['Date', 'Workout', 'Exercise', 'Equipment', 'Set', 'Weight', 'Unit', 'Reps', 'Notes'],
  ];
  for (const w of [...data.history].sort((a, b) => a.started - b.started))
    for (const e of w.exercises)
      e.sets.forEach((s, i) => {
        if (!loggedSet(e, s)) return;
        rows.push([
          localDate(w.finished ?? w.started, trainingZone()),
          savedWorkoutName(data, w),
          e.name,
          equipmentName(data, e, s),
          i + 1,
          Number(s.weight || 0),
          weightUnit(),
          Number(s.reps),
          w.notes,
        ]);
      });
  // The mark makes Excel read accents correctly.
  return '\ufeff' + rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
}
export async function exportSpreadsheet(data: Data) {
  const file = new File([workoutsCsv(data)], 'strength-trainer-workouts.csv', { type: 'text/csv' });
  if (isNative) return shareFile(file);
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return 'shared';
    } catch (error) {
      if ((error as Error).name === 'AbortError') return 'cancelled';
    }
  }
  const url = URL.createObjectURL(file),
    a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return 'downloaded';
}
