import { trainingZone } from './settings';
import { workoutDifficulty } from './carousel-selection';
import type { Data, Workout } from './data';
import { currentProgram, programView, rememberProgram } from './programs';
import { scheduleMetadata } from './program-schedule';
import {
  addDays,
  localDate,
  monday,
  cycleForDate,
  assertCalendar,
  type CalendarConfig,
} from './calendar';
import { type StreakFreeze } from './streak-freeze';
import { completedOccurrence, calendarCompletionReason } from './calendar-completion';
import { carouselWorkouts } from './workouts';
export interface WorkoutSuggestion {
  date: string;
  week: number;
  slotId: string;
  templateId: string;
  templateIds: string[];
  intensity: string;
  kind: "TODAY'S WORKOUT" | 'CATCH-UP WORKOUT' | 'NEXT WORKOUT';
}
function restContext(data: Data, now: number) {
  const today = localDate(now, trainingZone());
  const periods = (data.streak?.freezes || []).filter((p) => !p.cancelled);
  const active = periods.some((p) => p.start <= today && today <= p.end);
  const latest = periods.filter((p) => p.end < today).sort((a, b) => b.end.localeCompare(a.end))[0];
  const restart =
    latest && currentProgram(data)?.position?.restCalendarOverride !== restKey(latest)
      ? latest
      : undefined;
  return { today, periods, active, latest, restart };
}

function restartDate(metadata: ReturnType<typeof scheduleMetadata>, rest?: StreakFreeze) {
  if (!rest || !metadata.hasWeekdays) return;
  const firstCycle = metadata.cycles.find((c) => c.week === 1) || metadata.cycles[0];
  const firstDay = Math.min(...firstCycle.sessions.map((s) => s.day!));
  const resume = addDays(rest.end, 1);
  const scheduled = addDays(monday(resume), firstDay);
  return { date: scheduled < resume ? addDays(scheduled, 7) : scheduled, week: firstCycle.week };
}
const restKey = (rest: StreakFreeze) => JSON.stringify([rest.id, rest.start, rest.end]);

export function restRotationMessage(data: Data, now: number) {
  const program = currentProgram(data);
  if (!program || program.review || data.active) return null;
  const rest = restContext(data, now);
  if (rest.active) return 'Rest period active · Automatic rotation paused';
  if (!rest.restart) return null;
  const restart = restartDate(scheduleMetadata(program), rest.restart);
  const through =
    restart && program.calendar?.enabled !== false
      ? addDays(monday(restart.date), 6)
      : addDays(rest.restart.end, 7);
  if (rest.today > through) return null;
  const end = rest.restart.end;
  const completedSinceRest = data.history.some(
    (workout) =>
      !calendarCompletionReason(workout, now) && localDate(workout.finished!, trainingZone()) > end,
  );
  return completedSinceRest ? null : 'Rest complete · Starting Week 1';
}

export function calendarStatus(data: Data, now = Date.now()) {
  const p = currentProgram(data);
  if (!p || p.review)
    return 'Review the active training program before enabling calendar selection.';
  const metadata = scheduleMetadata(p);
  if (!metadata.hasWeekdays)
    return 'Assign workout weekdays in Settings → Calendar workout selection.';
  if (p.calendar?.enabled === false) return 'Calendar workout selection is off.';
  if (restContext(data, now).restart) return null; // The first scheduled day after rest supplies the anchor.
  if (!p.calendar) return 'Set a rotation anchor in Settings → Calendar workout selection.';
  if (!metadata.cycles.some((c) => c.week === p.calendar!.anchorWeek))
    return 'Review the calendar anchor: its program week is no longer available.';
  return null;
}
export function scheduledOccurrences(data: Data, now = Date.now()): WorkoutSuggestion[] {
  const p = currentProgram(data);
  if (!p || p.review) return [];
  const metadata = scheduleMetadata(p);
  if (!metadata.hasWeekdays) return [];
  const rest = restContext(data, now);
  const restart = restartDate(metadata, rest.restart);
  const config: CalendarConfig | undefined = restart
    ? {
        version: 1,
        enabled: true,
        days: p.calendar?.days || {},
        anchorDate: restart.date,
        anchorWeek: restart.week,
      }
    : p.calendar;
  if (!config) return [];
  const weeks = metadata.cycles.map((c) => c.week);
  const { today } = rest;
  const currentMonday = monday(today);
  const occurrences: WorkoutSuggestion[] = [];
  // A current/previous rotation is relevant for catch-up; older sessions remain manually accessible.
  for (let offset = -weeks.length; offset <= weeks.length + 1; offset++) {
    const start = addDays(currentMonday, offset * 7),
      week = cycleForDate(start, config, weeks);
    const cycle = metadata.cycles.find((c) => c.week === week);
    if (!cycle) continue;
    for (const session of cycle.sessions) {
      const date = addDays(start, session.day!);
      if (
        (restart && date < restart.date) ||
        rest.periods.some((p) => p.start <= date && date <= p.end)
      )
        continue;
      occurrences.push({
        date,
        week: cycle.week,
        slotId: session.slotId,
        templateId: session.templateIds[0],
        templateIds: session.templateIds,
        intensity: /^(hard|heavy)$/i.test(session.intensity || '')
          ? 'heavy'
          : session.intensity?.toLowerCase() || '',
        kind:
          date === today ? "TODAY'S WORKOUT" : date < today ? 'CATCH-UP WORKOUT' : 'NEXT WORKOUT',
      });
    }
  }
  occurrences.sort((a, b) => a.date.localeCompare(b.date));
  return occurrences;
}
export function suggestWorkout(
  data: Data,
  now = Date.now(),
  history: Workout[] = data.history,
): WorkoutSuggestion | null {
  if (restContext(data, now).active || calendarStatus(data, now)) return null;
  const p = currentProgram(data)!,
    today = localDate(now, trainingZone()),
    occurrences = scheduledOccurrences(data, now);
  const eligible = afterRestHistory(data, now, history);
  const isComplete = (s: WorkoutSuggestion) => !!completedOccurrence(data, p.id, s, now, eligible);
  const restart = restartDate(scheduleMetadata(p), restContext(data, now).restart);
  // During the restart week, keep Day 1 available if the app was opened late
  // or an in-progress workout delayed the return to the carousel.
  if (restart && today <= addDays(monday(restart.date), 6)) {
    const first = occurrences.find((s) => s.date === restart.date);
    if (first && !isComplete(first)) return first;
  }
  const scheduledToday = occurrences.filter((s) => s.date === today);
  const todayUnfinished = scheduledToday.find((s) => !isComplete(s));
  if (todayUnfinished) return todayUnfinished;
  const latestDate = occurrences.filter((s) => s.date < today).at(-1)?.date;
  // Today's completed session (especially the last of a week) moves forward rather than blocking on older misses.
  if (!scheduledToday.length && latestDate) {
    const catchup = occurrences.find((s) => s.date === latestDate && !isComplete(s));
    if (catchup) return catchup;
  }
  return occurrences.find((s) => s.date > today && !isComplete(s)) || null;
}
// Manual workouts during rest and sessions already open at its end stay in history.
function afterRestHistory(data: Data, now: number, history: Workout[]) {
  const ended = restContext(data, now).restart;
  return ended
    ? history.filter(
        (w) => Number.isFinite(w.started) && localDate(w.started, trainingZone()) > ended.end,
      )
    : history;
}

export interface CardCompletion {
  date: string;
  completed: boolean;
}
export function carouselCompletions(
  data: Data,
  now = Date.now(),
  history: Workout[] = data.history,
): Record<string, CardCompletion> {
  const p = currentProgram(data);
  if (!p || restContext(data, now).active) return {};
  const eligible = afterRestHistory(data, now, history);
  const week = data.rotationWeek || 1,
    todayMonday = monday(localDate(now, trainingZone())),
    occurrences = scheduledOccurrences(data, now).filter((s) => s.week === week),
    suggestion = suggestWorkout(data, now, history);
  const viewMonday = occurrences.some((s) => monday(s.date) === todayMonday)
    ? todayMonday
    : suggestion?.week === week
      ? monday(suggestion.date)
      : occurrences.filter((s) => monday(s.date) < todayMonday).at(-1)?.date;
  if (!viewMonday) return {};
  return Object.fromEntries(
    occurrences
      .filter((s) => monday(s.date) === monday(viewMonday))
      .map((s) => [
        s.slotId,
        { date: s.date, completed: !!completedOccurrence(data, p.id, s, now, eligible) },
      ]),
  );
}
export function matchesSuggestion(data: Data, suggestion: WorkoutSuggestion | null) {
  if (!suggestion || data.rotationWeek !== suggestion.week) return false;
  const cards = carouselWorkouts(
    data.rotation,
    data.rotationWeek,
    data.trainingProgram,
    data.week,
    currentProgram(data)?.calendar?.days,
  );
  const card = cards.find((c) => c.key === data.carouselWorkout) || cards[0];
  return (
    card?.key === suggestion.slotId &&
    // Switching EASY/HARD means this is no longer the planned session.
    (!suggestion.intensity || workoutDifficulty(data) === suggestion.intensity) &&
    !!card.templateKey &&
    suggestion.templateIds.includes(card.templateKey)
  );
}
export function applyAutomaticSelection(
  data: Data,
  now = Date.now(),
  savedHistory = data.history,
): Data {
  const p = currentProgram(data);
  const rest = restContext(data, now);
  if (data.active || rest.active || !p || p.review) return data;
  const suggestion = suggestWorkout(data, now, savedHistory);
  if (!suggestion) {
    // Respect disabled automatic suggestions and plans with no assigned calendar days.
    // A manual program still restarts on its first card once per confirmed rest period.
    if (!rest.restart || !calendarStatus(data, now)) return data;
    const key = restKey(rest.restart);
    if (p.position?.restRestart === key) return data;
    const cycles = scheduleMetadata(p).cycles;
    const week = (cycles.find((c) => c.week === 1) || cycles[0])?.week;
    const card = carouselWorkouts(
      data.rotation,
      week,
      data.trainingProgram,
      data.week,
      p.calendar?.days,
    )[0];
    if (!week || !card) return data;
    const next = rememberProgram(
      structuredClone({
        ...data,
        rotationWeek: week,
        carouselWorkout: card.key,
        difficultyOverride: undefined,
      }),
    );
    currentProgram(next)!.position!.restRestart = key;
    return next;
  }
  if (
    data.rotationWeek === suggestion.week &&
    data.carouselWorkout === suggestion.slotId &&
    data.week === suggestion.intensity &&
    !data.difficultyOverride
  )
    return data;
  return rememberProgram(
    structuredClone({
      ...data,
      rotationWeek: suggestion.week,
      carouselWorkout: suggestion.slotId,
      week: suggestion.intensity,
      difficultyOverride: undefined,
    }),
  );
}
export function automaticSelectionKey(data: Data, now: number) {
  const zone = trainingZone();
  return JSON.stringify([
    localDate(now, zone),
    zone,
    data.activeProgramId,
    currentProgram(data)?.calendar,
    currentProgram(data)?.position?.restCalendarOverride,
    data.streak?.freezes?.map((p) => [p.id, p.start, p.end, p.cancelled]),
    data.history.map((w) => [
      w.id,
      w.finished,
      w.name,
      w.programId,
      w.scheduledFor,
      w.started,
      w.cycleWeek,
      calendarCompletionReason(w, now),
    ]),
  ]);
}
export function configureCalendar(
  data: Data,
  config: NonNullable<ReturnType<typeof currentProgram>>['calendar'],
  now = Date.now(),
): Data {
  if (!config) throw Error('Choose a rotation anchor and weekday assignments.');
  assertCalendar(config);
  const next = structuredClone(data),
    p = currentProgram(next);
  if (!p) throw Error('Choose a training program first.');
  if (!programView(p).workouts.some((w) => w.week === config.anchorWeek))
    throw Error('Choose a valid anchor program week.');
  const lastRest = restContext(data, now).latest;
  if (
    lastRest &&
    (p.calendar?.anchorDate !== config.anchorDate || p.calendar.anchorWeek !== config.anchorWeek)
  ) {
    // A later explicit anchor replaces this restart, without suppressing future rests.
    p.position = { ...p.position, week: next.week, restCalendarOverride: restKey(lastRest) };
  }
  p.calendar = structuredClone(config);
  if (config.enabled && !scheduleMetadata(p).hasWeekdays)
    throw Error('Assign a weekday to every workout before enabling automatic selection.');
  return next;
}
