import type { Data } from './data';
import { hasWeights, type Unit } from './settings';

/** Data from before setup existed is always in kilograms, so it has nothing to choose. */
export function UnitSettings({
  data,
  change,
}: {
  data: Data;
  change: (fn: (d: Data) => Data) => void;
}) {
  const { settings } = data;
  if (!settings) return null;
  const fixed = hasWeights(data);
  return (
    <section className="card unit-settings" aria-labelledby="unit-title">
      <h2 id="unit-title">Weight unit</h2>
      <div className="segmented" role="group" aria-labelledby="unit-title">
        {(['kg', 'lb'] as Unit[]).map((unit) => (
          <button
            key={unit}
            disabled={fixed && settings.unit !== unit}
            aria-pressed={settings.unit === unit}
            className={settings.unit === unit ? 'chosen' : ''}
            onClick={() =>
              change((d) =>
                hasWeights(d) || !d.settings ? d : { ...d, settings: { ...d.settings, unit } },
              )
            }
          >
            {unit === 'kg' ? 'Kilograms' : 'Pounds'}
          </button>
        ))}
      </div>
      <p className="muted">
        {fixed
          ? 'Fixed because you have logged weights. Changing it would alter what your records mean.'
          : 'You can change this until you log your first weight.'}
      </p>
    </section>
  );
}
