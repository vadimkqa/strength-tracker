import { Plus } from 'lucide-react';
import { useContext, useState } from 'react';
import { WorkoutContext } from './ProgressionViews';
import type { Exercise } from './data';
import {
  ORIGINAL,
  recordIdentity,
  originalEquipment,
  type Variant,
  type Equipment,
} from './equipment';
import { switchEquipment } from './performance';
import { ExerciseDialog } from './ExerciseDialog';

export function VariantPicker({
  variants,
  value,
  select,
  disabled,
}: {
  variants: Variant[];
  value: string;
  select: (id: string) => void;
  disabled?: boolean;
}) {
  const label = (v: Variant) => v.name + (v.archived ? ' (archived)' : '');
  if (variants.length > 3 || variants.some((v) => label(v).length > 12))
    return (
      <select
        className="equipment-picker"
        disabled={disabled}
        aria-label="Equipment"
        value={value}
        onChange={(event) => select(event.target.value)}
      >
        {variants.map((v) => (
          <option key={v.id} value={v.id}>
            {label(v)}
          </option>
        ))}
      </select>
    );
  return (
    <div className="equipment-picker" role="group" aria-label="Equipment">
      {variants.map((v) => (
        <button
          key={v.id}
          disabled={disabled}
          aria-pressed={value === v.id}
          onClick={() => select(v.id)}
        >
          {label(v)}
        </button>
      ))}
    </div>
  );
}

export function EquipmentControls({
  exercise: e,
  editing,
  edit,
}: {
  exercise: Exercise;
  editing: boolean;
  edit: () => void;
}) {
  const context = useContext(WorkoutContext);
  const [manage, setManage] = useState(false),
    // null adds a new variant; undefined keeps the dialog closed.
    [naming, setNaming] = useState<Variant | null | undefined>();
  if (!context) return null;
  const { data, change } = context;
  const key = recordIdentity(e);
  const group = data.equipment?.[key] ?? originalEquipment();
  const current = e.variantId ?? ORIGINAL;
  const options = group.variants.filter((v) => !v.archived || v.id === current);
  const running = !!data.active?.controller?.running;
  function update(next: Equipment, selection?: string) {
    change((d) => {
      const w = d.active;
      const exercise = w?.exercises.find((x) => x.id === e.id);
      if (!w || !exercise || recordIdentity(exercise) !== key || w.controller?.running) return d;
      d.equipment = { ...d.equipment, [key]: next };
      if (selection) {
        next.lastId = selection;
        switchEquipment(w, exercise, selection, d.history);
      } else if (!exercise.variantId) {
        switchEquipment(w, exercise, ORIGINAL, d.history);
      }
      return d;
    });
  }
  function nameVariant(name: string, v?: Variant | null) {
    const variants = v
      ? group.variants.map((x) => (x.id === v.id ? { ...x, name } : x))
      : [...group.variants, { id: crypto.randomUUID(), name }];
    update({ ...group, variants });
  }
  function archive(v: Variant) {
    const variants = group.variants.map((x) =>
      x.id === v.id ? { ...x, archived: !x.archived } : x,
    );
    const defaultId =
      variants.find((x) => !x.archived && x.id === group.defaultId)?.id ??
      variants.find((x) => !x.archived)?.id;
    if (!defaultId) return;
    update(
      { variants, defaultId, lastId: group.lastId === v.id ? undefined : group.lastId },
      current === v.id ? defaultId : undefined,
    );
  }
  return (
    <>
      {editing && (
        <div className="equipment-editor">
          <div>
            <button onClick={edit}>Name & rest</button>
            <button aria-expanded={manage} onClick={() => setManage(!manage)}>
              Equipment variants
            </button>
          </div>
          {manage && (
            <>
              <p>
                Rename Original to identify your earlier sets. New variants start with no history.
              </p>
              <p>Switching remembers your last choice. Set a default to start there next time.</p>
              {group.variants.map((v) => (
                <section key={v.id}>
                  <strong>{v.name}</strong> {v.id === ORIGINAL && ' · Original history'}
                  {v.id === group.defaultId && ' · Default'}
                  {v.archived && ' · Archived'}
                  <div>
                    <button
                      disabled={running}
                      aria-label={'Rename ' + v.name}
                      onClick={() => setNaming(v)}
                    >
                      Rename
                    </button>
                    {!v.archived && v.id !== group.defaultId && (
                      <button
                        disabled={running}
                        aria-label={'Set ' + v.name + ' as default'}
                        onClick={() => update({ ...group, defaultId: v.id, lastId: undefined })}
                      >
                        Set default
                      </button>
                    )}
                    {(v.archived || options.length > 1) && (
                      <button
                        disabled={running}
                        aria-label={(v.archived ? 'Restore ' : 'Archive ') + v.name}
                        onClick={() => archive(v)}
                      >
                        {v.archived ? 'Restore' : 'Archive'}
                      </button>
                    )}
                  </div>
                </section>
              ))}
              <button className="with-icon" disabled={running} onClick={() => setNaming(null)}>
                <Plus /> Add variant
              </button>
              {running && <p>Stop the running set to change equipment.</p>}
              {naming !== undefined && (
                <ExerciseDialog
                  title={
                    naming?.id === ORIGINAL
                      ? 'Name the equipment used for your original sets'
                      : naming
                        ? 'Rename equipment'
                        : 'Add equipment'
                  }
                  action="Save"
                  label="Equipment name"
                  name={naming?.name}
                  taken={group.variants.filter((v) => v.id !== naming?.id).map((v) => v.name)}
                  submit={(name) => nameVariant(name, naming)}
                  close={() => setNaming(undefined)}
                />
              )}
            </>
          )}
        </div>
      )}
      {options.length === 1 && group.variants.length > 1 && (
        <small className="equipment-tag">{options[0].name}</small>
      )}
      {options.length > 1 && (
        <VariantPicker
          variants={options}
          value={current}
          disabled={running}
          select={(id) => {
            if (id !== current) update({ ...group }, id);
          }}
        />
      )}
    </>
  );
}
