import { useMemo, useState } from 'react';
import type { Workout } from './data';
import { muscleWeek } from './muscle-week';

const GUIDE = 10;
export function MuscleBalance({ history, now }: { history: Workout[]; now: number }) {
  const [back, setBack] = useState(0);
  const hour = Math.floor(now / 3_600_000);
  const { sets, unknown } = useMemo(
    () => muscleWeek(history, Date.now(), back),
    [history, hour, back],
  );
  const top = Math.max(GUIDE * 1.5, ...sets.map((s) => s.sets));
  return (
    <section className="card muscle-balance" aria-labelledby="muscle-title">
      <h2 id="muscle-title">Sets per muscle</h2>
      <div className="segmented" role="group" aria-label="Week shown">
        {['This week', 'Last week'].map((label, i) => (
          <button
            key={label}
            type="button"
            aria-pressed={back === i}
            className={back === i ? 'chosen' : ''}
            onClick={() => setBack(i)}
          >
            {label}
          </button>
        ))}
      </div>
      <ul style={{ '--guide': `${(GUIDE / top) * 100}%` } as React.CSSProperties}>
        {sets.map(({ muscle, sets }) => (
          <li key={muscle}>
            <span>{muscle}</span>
            <span className="muscle-track" aria-hidden="true">
              <i style={{ width: `${(sets / top) * 100}%` }} />
            </span>
            <strong>
              {sets}
              <span className="visually-hidden"> sets</span>
            </strong>
          </li>
        ))}
      </ul>
      <p className="muted">
        The line marks {GUIDE} sets, a common weekly target for building muscle. Helper muscles
        count as half a set.
        {unknown.length > 0 && ` Not counted: ${unknown.join(', ')}.`}
      </p>
    </section>
  );
}
