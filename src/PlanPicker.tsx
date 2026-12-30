import { useState } from 'react';
import {
  matchingPlans,
  PLACES,
  starterProgram,
  type Place,
  type StarterPlan,
} from './starter-plans';
import type { TrainingProgram } from './importing/model';

/** Choose a ready-made plan by place and training days. */
export function PlanPicker({
  selected,
  select,
}: {
  selected: StarterPlan | null;
  select: (plan: StarterPlan) => void;
}) {
  const [place, setPlace] = useState<Place>('gym'),
    [days, setDays] = useState(3);
  const choose = (place: Place, days: number) => {
    setPlace(place);
    setDays(days);
    select(matchingPlans(place, days)[0]);
  };
  return (
    <div className="plan-picker">
      <h3 id="plan-place">Where do you train?</h3>
      <div className="segmented" role="group" aria-labelledby="plan-place">
        {(Object.keys(PLACES) as Place[]).map((p) => (
          <button
            key={p}
            type="button"
            aria-pressed={place === p}
            className={place === p ? 'chosen' : ''}
            onClick={() => choose(p, days)}
          >
            {PLACES[p]}
          </button>
        ))}
      </div>
      <h3 id="plan-days">Days a week</h3>
      <div className="day-choices" role="group" aria-labelledby="plan-days">
        {[2, 3, 4, 5, 6].map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={days === n}
            onClick={() => choose(place, n)}
            aria-label={`${n} days`}
          >
            {n}
          </button>
        ))}
      </div>
      <h3 id="plan-choice">Pick a plan</h3>
      <div className="plan-choices" role="group" aria-labelledby="plan-choice">
        {matchingPlans(place, days).map((p) => (
          <div
            key={p.id}
            className="plan-choice"
            data-selected={selected?.id === p.id || undefined}
          >
            <button type="button" aria-pressed={selected?.id === p.id} onClick={() => select(p)}>
              <strong>{p.name}</strong>
              <span>{p.summary}</span>
            </button>
            {selected?.id === p.id && (
              <ul>
                {starterProgram(p).workouts.map((w) => (
                  <li key={w.id}>
                    <b>
                      {w.day!.slice(0, 3)} {w.name}
                    </b>
                    <span>{w.exercises.map((e) => e.name).join(', ')}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
/** Adds a ready-made plan beside existing programs; nothing is replaced. */
export function ReadyMadePlans({ onApply }: { onApply: (p: TrainingProgram) => Promise<void> }) {
  const [plan, setPlan] = useState<StarterPlan | null>(matchingPlans('gym', 3)[0]),
    [status, setStatus] = useState(''),
    [busy, setBusy] = useState(false);
  return (
    <section className="card" aria-labelledby="ready-plans-title">
      <h2 id="ready-plans-title">Ready-made plans</h2>
      <p className="muted">
        Add a plan to your programs. Your current programs and history stay as they are.
      </p>
      <details>
        <summary>Browse plans</summary>
        <PlanPicker
          selected={plan}
          select={(p) => {
            setPlan(p);
            setStatus('');
          }}
        />
        <button
          className="primary full"
          disabled={!plan || busy}
          onClick={async () => {
            setBusy(true);
            try {
              await onApply(starterProgram(plan!));
              setStatus(`${plan!.name} is now your active program.`);
            } catch (e) {
              setStatus('The plan was not added: ' + (e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          Add {plan?.name}
        </button>
      </details>
      {status && <p role="status">{status}</p>}
    </section>
  );
}
