import { Minus, Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { type Data, type Workout, newSet, formatTime } from './data';
import { wall, instant } from './corrections';
import { recordIdentity, ORIGINAL } from './equipment';
import { weightDraft } from './weight';

export function SavedWorkoutEditor({
  data,
  source,
  close,
  save,
}: {
  data: Data;
  source: Workout;
  close: () => void;
  save: (source: Workout, draft: Workout) => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState(() => structuredClone(source)),
    [duration, setDuration] = useState(() =>
      formatTime((source.finished! - source.started) / 1000).split(':'),
    ),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [dirty, setDirty] = useState(false);
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  function cancel() {
    if (!busy && (!dirty || confirm('Discard unsaved workout changes?'))) close();
  }
  function change(fn: (w: Workout) => void) {
    const w = structuredClone(draft);
    fn(w);
    setDraft(w);
    setDirty(true);
    setError('');
  }
  function update(start: number, end: number) {
    change((w) => {
      w.started = start;
      w.finished = end;
    });
    setDuration(end >= start ? formatTime((end - start) / 1000).split(':') : ['', '', '']);
  }
  const start = wall(draft.started),
    end = wall(draft.finished!);
  const validDuration = duration.every((x, i) => /^\d+$/.test(x) && Number(x) < (i ? 60 : 100000));
  function time(label: string, type: 'date' | 'time', stamp: string, apply: (n: number) => void) {
    const date = type === 'date';
    return (
      <label>
        {label}
        <input
          type={type}
          step={1}
          value={stamp.split('T')[date ? 0 : 1]}
          onChange={(event) => {
            const value = event.target.value;
            try {
              apply(
                instant(
                  date ? value + stamp.slice(10) : stamp.slice(0, 11) + value,
                  stamp === start ? draft.started : draft.finished!,
                ),
              );
            } catch (e) {
              window.alert((e as Error).message);
            }
          }}
        />
      </label>
    );
  }
  return (
    <dialog
      className="saved-editor"
      ref={dialog}
      aria-label="Edit workout"
      onCancel={(e) => {
        e.preventDefault();
        cancel();
      }}
    >
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          if (busy || !dirty || !validDuration) return;
          setBusy(true);
          try {
            await save(source, draft);
            close();
          } catch (e) {
            setError((e as Error).message);
            setBusy(false);
          }
        }}
      >
        <p className="eyebrow">SAVED WORKOUT · VIENNA</p>
        <h2>Edit workout</h2>
        <p>
          {source.displayName || source.name} · {source.week}
        </p>
        <fieldset disabled={busy}>
          <div className="correction-grid">
            {time('Workout date', 'date', end, (n) =>
              update(draft.started + n - draft.finished!, n),
            )}
            {time('End time', 'time', end, (n) => update(draft.started, n))}
            {time('Start date', 'date', start, (n) => update(n, draft.finished!))}
            {time('Start time', 'time', start, (n) => update(n, draft.finished!))}
          </div>
          <p className="muted">
            Streak credit follows the end date. Changing the workout date moves both times together.
          </p>
          <h3>Duration</h3>
          <div className="correction-grid duration-fields">
            {['Hours', 'Minutes', 'Seconds'].map((label, i) => (
              <label key={label}>
                {label}
                <input
                  inputMode="numeric"
                  value={duration[i]}
                  onFocus={(e) => e.target.select()}
                  onChange={(event) => {
                    const parts = [...duration];
                    parts[i] = event.target.value;
                    setDuration(parts);
                    setDirty(true);
                    if (parts.every((v, j) => /^\d+$/.test(v) && Number(v) < (j ? 60 : 100000)))
                      change((w) => {
                        w.finished =
                          w.started + (+parts[0] * 3600 + +parts[1] * 60 + +parts[2]) * 1000;
                      });
                  }}
                />
              </label>
            ))}
          </div>
          {!validDuration && (
            <p role="alert">
              Check the dates or enter a duration with minutes and seconds from 0 to 59.
            </p>
          )}
          {draft.exercises.map((e, i) => {
            const variants = data.equipment?.[recordIdentity(e)]?.variants;
            return (
              <section key={e.id || i}>
                <h3>{e.name}</h3>
                {e.sets.map((s, j) => {
                  const label = e.name + ' set ' + (j + 1);
                  return (
                    <div className="correct-set" key={s.id || j}>
                      <label>
                        <input
                          type="checkbox"
                          aria-label={'Completed ' + label}
                          checked={s.done && !s.skipped && !s.needsLogging}
                          onChange={() =>
                            change((w) => {
                              const row = w.exercises[i].sets[j];
                              row.done = !s.done || !!s.skipped || !!s.needsLogging;
                              row.skipped = false;
                              row.needsLogging = false;
                            })
                          }
                        />{' '}
                        {j + 1}
                      </label>
                      {(['reps', 'weight'] as const).map((field) => (
                        <label key={field}>
                          {field === 'reps' ? 'Reps' : 'Kg'}
                          <input
                            aria-label={field + ' ' + label}
                            inputMode={field === 'reps' ? 'numeric' : 'decimal'}
                            value={s[field]}
                            onChange={(event) =>
                              change((w) => {
                                w.exercises[i].sets[j][field] = weightDraft(event.target.value);
                              })
                            }
                          />
                        </label>
                      ))}
                      <button
                        type="button"
                        aria-label={'Remove ' + label}
                        onClick={() =>
                          change((w) => {
                            w.exercises[i].sets.splice(j, 1);
                          })
                        }
                      >
                        <Minus />
                      </button>
                      {variants && (
                        <select
                          aria-label={'Equipment ' + label}
                          value={s.variantId ?? ORIGINAL}
                          onChange={(event) =>
                            change((w) => {
                              w.exercises[i].sets[j].variantId = event.target.value;
                            })
                          }
                        >
                          {variants.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.name}
                              {v.archived ? ' (archived)' : ''}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  );
                })}
                <button
                  type="button"
                  onClick={() =>
                    change((w) => {
                      w.exercises[i].sets.push({
                        ...newSet(),
                        id: crypto.randomUUID(),
                        variantId: e.variantId ?? (variants ? ORIGINAL : undefined),
                      });
                    })
                  }
                >
                  <Plus /> Add set
                </button>
              </section>
            );
          })}
          <label>
            Workout notes
            <textarea
              value={draft.notes ?? ''}
              onChange={(event) =>
                change((w) => {
                  w.notes = event.target.value;
                })
              }
            />
          </label>
        </fieldset>
        {error && <p role="alert">{error}</p>}
        <div className="correction-actions">
          <button type="button" disabled={busy} onClick={cancel}>
            Cancel
          </button>
          <button className="primary" disabled={!dirty || busy || !validDuration}>
            Save changes
          </button>
        </div>
      </form>
    </dialog>
  );
}
