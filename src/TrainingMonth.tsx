import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { Data } from './data';
import { localDate } from './calendar';
import { STREAK_TIME_ZONE } from './streak';
import { savedWorkoutName } from './workout-completion';
import { monthGrid, shiftMonth, trainedDays } from './training-calendar';

const format = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Date(date + 'T12:00Z').toLocaleDateString(undefined, { timeZone: 'UTC', ...options });

export function TrainingMonth({ data, now }: { data: Data; now: number }) {
  const today = localDate(now, STREAK_TIME_ZONE),
    current = today.slice(0, 7);
  const days = useMemo(() => trainedDays(data.history, Date.now()), [data.history, today]);
  const [month, setMonth] = useState(current),
    [picked, setPicked] = useState<string | null>(null);
  const grid = monthGrid(month);
  const count = grid.filter((d) => d.startsWith(month) && days.has(d)).length;
  const sessions = (picked && days.get(picked)) || [];
  const step = (by: number) => {
    setMonth(shiftMonth(month, by));
    setPicked(null);
  };
  return (
    <section className="card training-month" aria-labelledby="month-title">
      <div className="month-head">
        <button type="button" aria-label="Previous month" onClick={() => step(-1)}>
          <ChevronLeft />
        </button>
        <div>
          <h2 id="month-title">{format(month + '-01', { month: 'long', year: 'numeric' })}</h2>
          <p className="muted">
            {count} training {count === 1 ? 'day' : 'days'}
          </p>
        </div>
        <button
          type="button"
          aria-label="Next month"
          disabled={month >= current}
          onClick={() => step(1)}
        >
          <ChevronRight />
        </button>
      </div>
      <div className="month-grid">
        {grid.slice(0, 7).map((d) => (
          <span key={d} className="month-weekday" aria-hidden="true">
            {format(d, { weekday: 'narrow' })}
          </span>
        ))}
        {grid.map((d) => {
          if (!d.startsWith(month)) return <span key={d} />;
          const trained = days.has(d);
          const className = `month-day ${trained ? 'trained' : ''} ${d === today ? 'today' : ''}`;
          return trained ? (
            <button
              key={d}
              type="button"
              className={className}
              aria-pressed={picked === d}
              aria-label={`${format(d, { day: 'numeric', month: 'long' })}, trained`}
              onClick={() => setPicked(picked === d ? null : d)}
            >
              {Number(d.slice(8))}
            </button>
          ) : (
            <span key={d} className={className}>
              {Number(d.slice(8))}
            </span>
          );
        })}
      </div>
      {sessions.length > 0 && (
        <p className="month-picked" role="status">
          {format(picked!, { weekday: 'long', day: 'numeric', month: 'short' })}:{' '}
          {sessions.map((w) => savedWorkoutName(data, w)).join(', ')}
        </p>
      )}
    </section>
  );
}
