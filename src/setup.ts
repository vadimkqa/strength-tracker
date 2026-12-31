import { localDate } from './calendar';
import type { Data } from './data';
import { compileProgram } from './importing/compilation';
import type { AppSettings, Unit } from './settings';
import { STARTER_PLANS, starterProgram, type StarterPlan } from './starter-plans';
import { defaultPlan } from './templates';

/** Tests of the original built-in program open the app without the setup screen. */
const SKIP_KEY = 'strength-tracker-skip-setup';
const skipped = () => {
  try {
    return localStorage.getItem(SKIP_KEY) !== null;
  } catch {
    return false;
  }
};
/** Only an untouched install. Anything a person made or chose keeps the app exactly as it was. */
export function needsSetup(data: Data) {
  const [program] = data.programs || [];
  return (
    !data.settings &&
    !data.history.length &&
    !data.active &&
    data.programs?.length === 1 &&
    program.id === 'built-in' &&
    !program.calendar &&
    !data.equipment &&
    !data.streak?.freezes?.length &&
    !Object.keys(data.streak?.targets || {}).length &&
    JSON.stringify(data.plan) === JSON.stringify(defaultPlan()) &&
    !skipped()
  );
}
/** The first choice replaces only the untouched example program of a new install. */
export function setUp(
  data: Data,
  choice: { unit: Unit; timeZone: string; plan?: StarterPlan },
  now = Date.now(),
): Data {
  if (!needsSetup(data)) throw Error('The app is already set up. Nothing was changed.');
  const settings: AppSettings = { version: 1, unit: choice.unit, timeZone: choice.timeZone };
  const program = starterProgram(choice.plan || STARTER_PLANS[1]);
  const templates = compileProgram(program);
  const next: Data = {
    ...data,
    settings,
    programs: [
      {
        id: crypto.randomUUID(),
        name: program.name,
        program,
        templates,
        // The plan names its weekdays, so the app can open on today's workout right away.
        calendar: {
          version: 1,
          enabled: true,
          anchorDate: localDate(now, choice.timeZone),
          anchorWeek: 1,
          days: {},
        },
      },
    ],
    programLibraryVersion: 1,
    trainingProgram: structuredClone(program),
    plan: structuredClone(templates),
    rotationWeek: 1,
    carouselWorkout: program.workouts[0].slotId,
  };
  next.activeProgramId = next.programs![0].id;
  delete next.rotation;
  delete next.difficultyOverride;
  // No workout exists yet, so the schedule starts fresh in the chosen time zone.
  delete next.streak;
  return next;
}
