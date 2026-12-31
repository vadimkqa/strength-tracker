import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { setBodyWeight, visibleBodyWeights } from './body-weight';
import { addDays, localDate } from './calendar';
import type { Data } from './data';
import { trainingZone, weightUnit } from './settings';
import { weightDraft, weightValue } from './weight';

const day = (date: string) =>
  new Date(date + 'T12:00Z').toLocaleDateString(undefined, {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
  });
const time = (date: string) => Date.parse(date + 'T12:00Z');
const [W, H, PAD] = [300, 90, 8];

export function BodyWeightCard({
  data,
  change,
  now,
}: {
  data: Data;
  change: (fn: (d: Data) => Data) => void;
  now: number;
}) {
  const today = localDate(now, trainingZone());
  const entries = visibleBodyWeights(data.bodyWeights);
  const latest = entries.at(-1);
  const [draft, setDraft] = useState(''),
    [error, setError] = useState(''),
    [picked, setPicked] = useState<string | null>(null);
  const shown = entries.filter((b) => b.date >= addDays(today, -90));
  const values = shown.map((b) => weightValue(b.weight)!);
  const low = Math.min(...values),
    high = Math.max(...values);
  const x = (date: string) =>
    PAD +
    ((time(date) - time(shown[0].date)) / (time(shown.at(-1)!.date) - time(shown[0].date))) *
      (W - 2 * PAD);
  const y = (value: number) =>
    high === low ? H / 2 : PAD + ((high - value) / (high - low)) * (H - 2 * PAD);
  const month = entries.find((b) => b.date >= addDays(today, -30));
  const difference =
    latest && month && month !== latest
      ? Math.round((weightValue(latest.weight)! - weightValue(month.weight)!) * 10) / 10
      : null;
  const point = shown.find((b) => b.date === picked) ?? shown.at(-1);
  return (
    <section className="card body-weight" aria-labelledby="body-weight-title">
      <h2 id="body-weight-title">Body weight</h2>
      {latest && (
        <p className="body-weight-latest">
          <strong>
            {latest.weight} {weightUnit()}
          </strong>
          <span className="muted">
            {day(latest.date)}
            {difference !== null &&
              `, ${difference > 0 ? '+' : difference < 0 ? '−' : ''}${Math.abs(difference)} ${weightUnit()} since ${day(month!.date)}`}
          </span>
        </p>
      )}
      {shown.length > 1 && (
        <figure>
          <svg
            viewBox={`0 0 ${W} ${H}`}
            role="img"
            aria-label={`Body weight from ${day(shown[0].date)} to ${day(shown.at(-1)!.date)}, between ${low} and ${high} ${weightUnit()}`}
            onPointerDown={(e) => {
              const box = e.currentTarget.getBoundingClientRect();
              const at = ((e.clientX - box.left) / box.width) * W;
              setPicked(
                shown.reduce((a, b) =>
                  Math.abs(x(b.date) - at) < Math.abs(x(a.date) - at) ? b : a,
                ).date,
              );
            }}
          >
            <polyline points={shown.map((b, i) => `${x(b.date)},${y(values[i])}`).join(' ')} />
            <circle cx={x(point!.date)} cy={y(weightValue(point!.weight)!)} r="4.5" />
          </svg>
          <figcaption role="status">
            {day(point!.date)}: {point!.weight} {weightUnit()}
          </figcaption>
        </figure>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          try {
            setBodyWeight(data.bodyWeights, today, draft);
            change((d) => ({ ...d, bodyWeights: setBodyWeight(d.bodyWeights, today, draft) }));
            setDraft('');
            setError('');
            setPicked(null);
          } catch (error) {
            setError((error as Error).message);
          }
        }}
      >
        <label>
          Today ({weightUnit()})
          <input
            inputMode="decimal"
            autoComplete="off"
            placeholder={latest?.weight || '0'}
            value={draft}
            onChange={(e) => setDraft(weightDraft(e.target.value))}
          />
        </label>
        <button disabled={!draft.trim()}>
          {latest?.date === today ? 'Update weight' : 'Save weight'}
        </button>
      </form>
      {error && (
        <p role="alert" className="import-warning">
          {error}
        </p>
      )}
      {entries.length > 0 && (
        <details>
          <summary>All entries</summary>
          <ul className="body-weight-list">
            {[...entries].reverse().map((b) => (
              <li key={b.date}>
                <span>{b.date}</span>
                <b>
                  {b.weight} {weightUnit()}
                </b>
                <button
                  aria-label={`Delete body weight of ${b.date}`}
                  onClick={() => {
                    if (confirm(`Delete the body weight of ${day(b.date)}?`))
                      change((d) => ({
                        ...d,
                        bodyWeights: setBodyWeight(d.bodyWeights, b.date, null),
                      }));
                  }}
                >
                  <Trash2 />
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
