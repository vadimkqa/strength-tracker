import { useState } from 'react';
import { BackupRestore } from './BackupPanel';
import { PlanPicker } from './PlanPicker';
import { deviceTimeZone, suggestedUnit, type Unit } from './settings';
import { matchingPlans, type StarterPlan } from './starter-plans';

interface Props {
  start: (choice: { unit: Unit; timeZone: string; plan?: StarterPlan }) => void;
  restore: (source: unknown) => Promise<void>;
}
export function SetupScreen({ start, restore }: Props) {
  const [unit, setUnit] = useState<Unit>(() => suggestedUnit()),
    [plan, setPlan] = useState<StarterPlan>(matchingPlans('gym', 3)[0]),
    [timeZone] = useState(deviceTimeZone);
  return (
    <section className="setup" aria-labelledby="setup-title">
      <h1 id="setup-title">Set up your training</h1>
      <p className="muted">
        No account needed. Your workouts stay on this phone, and you can change your plan anytime.
      </p>
      <h3 id="setup-unit">Weights in</h3>
      <div className="segmented" role="group" aria-labelledby="setup-unit">
        {(['kg', 'lb'] as const).map((u) => (
          <button
            key={u}
            type="button"
            aria-pressed={unit === u}
            className={unit === u ? 'chosen' : ''}
            onClick={() => setUnit(u)}
          >
            {u === 'kg' ? 'Kilograms' : 'Pounds'}
          </button>
        ))}
      </div>
      <p className="muted">You can change this until you log your first weight.</p>
      <PlanPicker selected={plan} select={setPlan} />
      <button className="primary full setup-start" onClick={() => start({ unit, timeZone, plan })}>
        Start with {plan.name}
      </button>
      <details>
        <summary>I have my own plan</summary>
        <p className="muted">
          Import it from a text, spreadsheet, Word, PDF or Pages file in Settings, or edit a
          ready-made plan there.
        </p>
        <button className="full" onClick={() => start({ unit, timeZone })}>
          Open Settings
        </button>
      </details>
      <details>
        <summary>I have a backup from another phone</summary>
        <BackupRestore onRestore={restore} />
      </details>
      <p className="muted setup-health">
        This app gives general training information, not medical advice. If you have an injury or a
        health condition, ask a professional before you start.
      </p>
    </section>
  );
}
