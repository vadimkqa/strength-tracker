import { Check, Minus, Snowflake } from 'lucide-react';
import type { TrainingDay } from './streak';
import type { StreakFreeze } from './streak-freeze';

const appearances = {
  completed: { label: 'Done', symbol: <Check />, description: 'Completed' },
  freeze: { label: 'Freeze', symbol: <Snowflake />, description: 'Freeze · Recorded rest period' },
  missed: { label: 'Missed', symbol: '!', description: 'Missed planned day; make-ups allowed' },
  scheduled: { label: 'Plan', symbol: '', description: 'Scheduled, not yet completed' },
  rest: { label: 'Rest', symbol: <Minus />, description: 'Rest day' },
  unspecified: { label: 'Set up', symbol: '?', description: 'Weekday not configured' },
};

export function TrainingWeekCalendar({
  days,
  restPeriods,
}: {
  days: TrainingDay[];
  restPeriods: readonly StreakFreeze[];
}) {
  return (
    <ol className="training-week-calendar" aria-label="Monday to Sunday training calendar">
      {days.map((day) => {
        const covered = restPeriods.some(
          (period) => !period.cancelled && period.start <= day.date && day.date <= period.end,
        );
        // Calendar presentation only. The report retains the original schedule and training credit.
        const state = day.complete ? 'completed' : covered ? 'freeze' : day.state;
        const { label, symbol, description } = appearances[state];
        const status =
          day.complete && !covered && day.scheduled === false
            ? 'Completed on a rest day (make-up)'
            : day.complete && day.scheduled === null && !covered
              ? 'Completed training day'
              : description;
        return (
          <li
            key={day.date}
            className={`training-calendar-day ${state}${day.today ? ' today' : ''}`}
            aria-current={day.today ? 'date' : undefined}
            aria-label={`${day.weekday} ${day.date}: ${status}`}
          >
            <span className="training-calendar-weekday">{day.weekday.slice(0, 3)}</span>
            <span className="training-calendar-date">{Number(day.date.slice(-2))}</span>
            <span className="training-calendar-symbol" aria-hidden="true">
              {symbol}
            </span>
            <span className="training-calendar-state" aria-hidden="true">
              {label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
