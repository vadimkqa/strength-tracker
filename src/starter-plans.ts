import type {
  ProgramExercise,
  ProgramWorkout,
  TargetSet,
  TrainingProgram,
} from './importing/model';
import { WEEKDAYS } from './calendar';
import { exerciseIdentity } from './equipment';
import { findExercise } from './exercise-library';

export type Place = 'gym' | 'dumbbells' | 'bodyweight';
export const PLACES: Record<Place, string> = {
  gym: 'Full gym',
  dumbbells: 'Dumbbells',
  bodyweight: 'No equipment',
};
/** "Name sets×min-max rest", separated by commas. */
type Day = [name: string, exercises: string];
export interface StarterPlan {
  id: string;
  name: string;
  place: Place;
  summary: string;
  /** Monday is 0. One entry per workout. */
  weekdays: number[];
  days: Day[];
}
export const STARTER_PLANS: StarterPlan[] = [
  {
    id: 'full-body-2',
    name: 'Full Body, 2 days',
    place: 'gym',
    summary: 'The whole body twice a week. Good for busy weeks or a first plan.',
    weekdays: [0, 3],
    days: [
      [
        'Full Body A',
        'Squat 3×6-10 150,Bench Press 3×6-10 150,Seated Cable Row 3×8-12 120,Romanian Deadlift 2×8-12 120,Lateral Raise 2×12-20 60,Plank 2×30-60 60',
      ],
      [
        'Full Body B',
        'Leg Press 3×8-12 150,Overhead Press 3×6-10 150,Lat Pulldown 3×8-12 120,Incline Dumbbell Press 2×8-12 120,Hamstring Curl 2×10-15 90,Dumbbell Curl 2×10-15 60',
      ],
    ],
  },
  {
    id: 'full-body-3',
    name: 'Full Body, 3 days',
    place: 'gym',
    summary: 'Every muscle three times a week with rest days between. A solid start for beginners.',
    weekdays: [0, 2, 4],
    days: [
      [
        'Full Body A',
        'Squat 3×6-10 150,Bench Press 3×6-10 150,Seated Cable Row 3×8-12 120,Lateral Raise 2×12-20 60,Calf Raise 2×10-15 60',
      ],
      [
        'Full Body B',
        'Romanian Deadlift 3×6-10 150,Overhead Press 3×6-10 150,Lat Pulldown 3×8-12 120,Leg Extension 2×10-15 90,Plank 2×30-60 60',
      ],
      [
        'Full Body C',
        'Leg Press 3×8-12 150,Incline Dumbbell Press 3×8-12 120,Chest-Supported Row 3×8-12 120,Hamstring Curl 2×10-15 90,Dumbbell Curl 2×10-15 60,Triceps Pushdown 2×10-15 60',
      ],
    ],
  },
  {
    id: 'push-pull-legs-3',
    name: 'Push Pull Legs, 3 days',
    place: 'gym',
    summary: 'Pressing, pulling and legs on separate days. Each muscle once a week with more sets.',
    weekdays: [0, 2, 4],
    days: [
      [
        'Push',
        'Bench Press 4×6-10 150,Overhead Press 3×6-10 150,Incline Dumbbell Press 3×8-12 120,Lateral Raise 3×12-20 60,Triceps Pushdown 3×10-15 60',
      ],
      [
        'Pull',
        'Pull-ups 4×5-10 150,Seated Cable Row 4×8-12 120,Lat Pulldown 3×8-12 120,Face Pull 3×12-20 60,Dumbbell Curl 3×10-15 60',
      ],
      [
        'Legs',
        'Squat 4×6-10 180,Romanian Deadlift 4×8-12 150,Leg Press 3×10-15 120,Hamstring Curl 3×10-15 90,Calf Raise 4×10-15 60',
      ],
    ],
  },
  {
    id: 'upper-lower-4',
    name: 'Upper Lower, 4 days',
    place: 'gym',
    summary: 'Upper and lower body twice each. A balanced next step after full body.',
    weekdays: [0, 1, 3, 4],
    days: [
      [
        'Upper A',
        'Bench Press 4×5-8 180,Barbell Row 4×6-10 150,Overhead Press 3×6-10 150,Lat Pulldown 3×8-12 120,Triceps Pushdown 2×10-15 60,Dumbbell Curl 2×10-15 60',
      ],
      [
        'Lower A',
        'Squat 4×5-8 180,Romanian Deadlift 3×6-10 150,Leg Extension 3×10-15 90,Calf Raise 3×10-15 60,Hanging Leg Raise 3×8-15 60',
      ],
      [
        'Upper B',
        'Incline Dumbbell Press 4×8-12 120,Seated Cable Row 4×8-12 120,Lateral Raise 3×12-20 60,Face Pull 3×12-20 60,Overhead Triceps Extension 2×10-15 60,Hammer Curl 2×10-15 60',
      ],
      [
        'Lower B',
        'Leg Press 4×8-12 150,Hip Thrust 3×8-12 120,Hamstring Curl 3×10-15 90,Bulgarian Split Squat 2×8-12 90,Calf Raise 3×12-20 60',
      ],
    ],
  },
  {
    id: 'push-pull-legs-6',
    name: 'Push Pull Legs, 6 days',
    place: 'gym',
    summary: 'Six focused sessions. For experienced lifters who recover well.',
    weekdays: [0, 1, 2, 3, 4, 5],
    days: [
      [
        'Push A',
        'Bench Press 4×5-8 180,Dumbbell Shoulder Press 3×8-12 120,Cable Fly 3×10-15 90,Lateral Raise 3×12-20 60,Triceps Pushdown 3×10-15 60',
      ],
      [
        'Pull A',
        'Barbell Row 4×6-10 150,Lat Pulldown 3×8-12 120,Face Pull 3×12-20 60,Barbell Curl 3×8-12 60',
      ],
      [
        'Legs A',
        'Squat 4×5-8 180,Hamstring Curl 3×8-12 90,Leg Extension 3×10-15 90,Calf Raise 4×10-15 60',
      ],
      [
        'Push B',
        'Overhead Press 4×5-8 180,Incline Dumbbell Press 3×8-12 120,Chest Press 3×10-15 90,Lateral Raise 3×12-20 60,Overhead Triceps Extension 3×10-15 60',
      ],
      [
        'Pull B',
        'Pull-ups 4×5-10 150,Seated Cable Row 3×8-12 120,Rear Delt Fly 3×12-20 60,Hammer Curl 3×10-15 60',
      ],
      [
        'Legs B',
        'Romanian Deadlift 4×6-10 150,Leg Press 3×10-15 120,Hip Thrust 3×8-12 120,Calf Raise 4×12-20 60,Cable Crunch 3×10-15 60',
      ],
    ],
  },
  {
    id: 'dumbbells-3',
    name: 'Dumbbells at Home, 3 days',
    place: 'dumbbells',
    summary: 'Full-body sessions with one pair of dumbbells and a bench or sturdy chair.',
    weekdays: [0, 2, 4],
    days: [
      [
        'Home A',
        'Goblet Squat 3×8-15 120,Dumbbell Bench Press 3×8-12 120,One-Arm Dumbbell Row 3×8-12 90,Lateral Raise 3×12-20 60,Plank 2×30-60 60',
      ],
      [
        'Home B',
        'Dumbbell Romanian Deadlift 3×8-12 120,Dumbbell Shoulder Press 3×8-12 120,Lunge 3×8-12 90,Dumbbell Curl 3×10-15 60,Dead Bug 2×8-15 60',
      ],
      [
        'Home C',
        'Bulgarian Split Squat 3×8-12 120,Incline Dumbbell Press 3×8-12 120,One-Arm Dumbbell Row 3×10-15 90,Rear Delt Fly 3×12-20 60,Hammer Curl 2×10-15 60',
      ],
    ],
  },
  {
    id: 'bodyweight-3',
    name: 'No Equipment, 3 days',
    place: 'bodyweight',
    summary: 'Train anywhere. For rows you need a sturdy table or low bar.',
    weekdays: [0, 2, 4],
    days: [
      [
        'Bodyweight A',
        'Push-ups 4×6-20 90,Bodyweight Squat 4×12-25 90,Inverted Row 4×6-15 90,Plank 3×30-60 60',
      ],
      [
        'Bodyweight B',
        'Pike Push-ups 3×5-12 90,Lunge 4×8-15 90,Glute Bridge 3×12-20 60,Dead Bug 3×8-15 60',
      ],
      [
        'Bodyweight C',
        'Push-ups 4×6-20 90,Step-ups 3×8-15 90,Inverted Row 4×6-15 90,Bench Dips 3×6-15 60,Glute Bridge 3×12-20 60',
      ],
    ],
  },
];

/** Same normalized format as an imported plan, so every program feature works with it. */
export function starterProgram(plan: StarterPlan): TrainingProgram {
  const workouts = plan.days.map(([name, text], order): ProgramWorkout => {
    const id = `${plan.id}-${order + 1}`;
    return {
      id,
      slotId: id,
      name,
      week: 1,
      day: WEEKDAYS[plan.weekdays[order]],
      order,
      // Enables the Easy switch for lighter days and keeps the two apart in progression.
      intensity: 'hard',
      groups: [],
      source: [],
      exercises: text.split(',').map((entry, i): ProgramExercise => {
        const [, exercise, sets, min, max, rest] = entry.match(/^(.+) (\d+)×(\d+)-(\d+) (\d+)$/)!;
        const target = (number: number): TargetSet => ({
          number,
          minReps: Number(min),
          maxReps: Number(max),
          repsText: `${min}–${max}`,
          weight: null,
          rpe: null,
          rir: null,
          effort: null,
          restSeconds: Number(rest),
          source: { line: 0, text: '' },
        });
        return {
          id: `${id}-${i + 1}`,
          identity: exerciseIdentity(exercise),
          name: exercise,
          order: i,
          intensity: null,
          setCount: Number(sets),
          sets: Array.from({ length: Number(sets) }, (_, n) => target(n + 1)),
          optional: false,
          alternatives: [],
          groupId: null,
          notes: '',
          source: [],
          issues: [],
        };
      }),
    };
  });
  return {
    schemaVersion: 1,
    id: plan.id,
    name: plan.name,
    source: { name: plan.name, format: 'starter', text: '' },
    notes: `${plan.summary} Start with a weight you could lift about two more times. When you reach the top of the rep range in every set, add a little weight.`,
    workouts,
    rotation: null,
    issues: [],
  };
}
/** Plans for this place, closest number of training days first. */
export function matchingPlans(place: Place, days: number) {
  return STARTER_PLANS.filter((p) => p.place === place).sort(
    (a, b) => Math.abs(a.days.length - days) - Math.abs(b.days.length - days),
  );
}
/** Largest groups first, for the workout card. */
export function workoutMuscles(names: string[], limit = 3) {
  const totals = new Map<string, number>();
  for (const name of names)
    for (const m of findExercise(name)?.main || []) totals.set(m, (totals.get(m) || 0) + 1);
  return [...totals]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([m]) => m);
}
