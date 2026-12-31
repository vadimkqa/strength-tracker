import { weightUnit } from './settings';
import { useMemo, useState } from 'react';
import type { Workout } from './data';
import { weeklyTraining, type TrainingWeek } from './weekly';

const kg = (value: number) => `${Math.round(value).toLocaleString()} ${weightUnit()}`;
const day = (date: string) =>
  new Date(date + 'T12:00Z').toLocaleDateString(undefined, {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
  });
const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
const describe = (w: TrainingWeek) =>
  `${kg(w.volume)} · ${count(w.sets, 'set')} · ${count(w.workouts, 'workout')}`;

export function WeeklyProgress({ history, now }: { history: Workout[]; now: number }) {
  const hour = Math.floor(now / 3_600_000);
  const weeks = useMemo(() => weeklyTraining(history, Date.now()), [history, hour]);
  const [picked, setPicked] = useState<string | null>(null);
  const current = weeks.at(-1)!,
    previous = weeks.at(-2)!,
    shown = weeks.find((w) => w.week === picked) || current,
    top = Math.max(...weeks.map((w) => w.volume), 1);
  return (
    <section className="card weekly" aria-labelledby="weekly-title">
      <p className="eyebrow">THIS WEEK</p>
      <h2 id="weekly-title">{kg(current.volume)} lifted</h2>
      <p className="muted">
        {count(current.sets, 'set')} in {count(current.workouts, 'workout')} · last week{' '}
        {kg(previous.volume)}
      </p>
      <div className="weekly-bars" role="group" aria-label="Weekly volume, last 8 weeks">
        {weeks.map((w) => (
          <button
            key={w.week}
            type="button"
            aria-pressed={shown.week === w.week}
            aria-label={`Week of ${day(w.week)}: ${describe(w)}`}
            onClick={() => setPicked(w.week)}
          >
            <i style={{ height: `${(w.volume / top) * 100}%` }} />
          </button>
        ))}
      </div>
      <div className="weekly-axis" aria-hidden="true">
        <span>{day(weeks[0].week)}</span>
        <span>This week</span>
      </div>
      <p className="weekly-picked" role="status">
        Week of {day(shown.week)}: {describe(shown)}
      </p>
    </section>
  );
}
