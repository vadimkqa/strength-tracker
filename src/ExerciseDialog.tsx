import { useEffect, useRef, useState } from 'react';
import type { Data } from './data';
import { MUSCLES, searchLibrary, type Muscle } from './exercise-library';

/** Exercise names already used in plans and history, most recent first. */
export function knownExercises(data: Data) {
  const names = new Map<string, string>();
  for (const name of [
    ...data.history.flatMap((w) => w.exercises.map((e) => e.name)),
    ...Object.values(data.plan).flatMap((rows) => rows.map((r) => r[0])),
  ])
    if (!names.has(name.toLowerCase())) names.set(name.toLowerCase(), name);
  return [...names.values()];
}
export function suggestExercises(names: string[], query: string, limit = 6) {
  const q = query.trim().toLowerCase();
  const found = names.filter((n) => n.toLowerCase().includes(q) && n.toLowerCase() !== q);
  // Names that begin with the text come first; otherwise keep the most recent order.
  return [
    ...found.filter((n) => n.toLowerCase().startsWith(q)),
    ...found.filter((n) => !n.toLowerCase().startsWith(q)),
  ].slice(0, limit);
}

interface Props {
  title: string;
  action: string;
  /** What is being named, e.g. "Equipment name". */
  label?: string;
  /** Names already in use, which cannot be chosen again. */
  taken?: string[];
  name?: string;
  /** Omit to leave rest out of the form. */
  rest?: number | null;
  names?: string[];
  /** Offer the built-in exercises, filtered by muscle. */
  library?: boolean;
  submit: (name: string, rest: number | null) => void;
  close: () => void;
}
export function ExerciseDialog({
  title,
  action,
  label = 'Exercise name',
  taken = [],
  name = '',
  rest,
  names = [],
  library = false,
  ...props
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [text, setText] = useState(name),
    [seconds, setSeconds] = useState(rest == null ? '' : String(rest));
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);
  const suggestions = text === name && name ? [] : suggestExercises(names, text);
  const [muscle, setMuscle] = useState<Muscle | null>(null);
  const offered = new Set(suggestions.map((n) => n.toLowerCase()));
  const guides = library
    ? searchLibrary(text, muscle).filter(
        (e) => !offered.has(e.name.toLowerCase()) && !taken.includes(e.name),
      )
    : [];
  const validRest = seconds.trim() === '' || (Number(seconds) >= 0 && Number(seconds) <= 3600);
  const duplicate = taken.some((n) => n.toLowerCase() === text.trim().toLowerCase());
  function save(value: string) {
    if (!value.trim() || !validRest || duplicate) return;
    props.submit(value.trim(), seconds.trim() === '' ? null : Math.round(Number(seconds)));
    props.close();
  }
  return (
    <dialog
      ref={dialog}
      className="saved-editor exercise-dialog"
      aria-label={title}
      // Keep drags inside the dialog from switching the workout screens behind it.
      onPointerDown={(e) => e.stopPropagation()}
      onPointerUp={(e) => e.stopPropagation()}
      onCancel={(e) => {
        e.preventDefault();
        props.close();
      }}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save(text);
        }}
      >
        <h2>{title}</h2>
        <label>
          {label}
          <input
            autoFocus
            autoComplete="off"
            maxLength={120}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </label>
        {duplicate && (
          <p className="import-warning" role="alert">
            This name is already in use.
          </p>
        )}
        {suggestions.length > 0 && (
          <div className="exercise-suggestions" role="group" aria-label="Suggestions">
            {suggestions.map((n) => (
              <button key={n} type="button" onClick={() => save(n)}>
                {n}
              </button>
            ))}
          </div>
        )}
        {library && (
          <>
            <div className="muscle-filter" role="group" aria-label="Filter by muscle">
              {MUSCLES.map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={muscle === m}
                  onClick={() => setMuscle(muscle === m ? null : m)}
                >
                  {m}
                </button>
              ))}
            </div>
            <div className="library-results" role="group" aria-label="Exercise library">
              {guides.map((e) => (
                <button key={e.name} type="button" onClick={() => save(e.name)}>
                  <b>{e.name}</b>
                  <span>
                    {e.main.join(', ')} ({e.gear.toLowerCase()})
                  </span>
                </button>
              ))}
              {!guides.length && !suggestions.length && (
                <p className="muted">No match in the library. Tap {action} to use your own name.</p>
              )}
            </div>
          </>
        )}
        {rest !== undefined && (
          <label>
            Rest between sets (seconds)
            <input
              type="number"
              inputMode="numeric"
              min="0"
              max="3600"
              placeholder="Not set"
              value={seconds}
              onChange={(e) => setSeconds(e.target.value)}
            />
          </label>
        )}
        <div className="exercise-dialog-actions">
          <button type="button" onClick={props.close}>
            Cancel
          </button>
          <button className="primary" disabled={!text.trim() || !validRest || duplicate}>
            {action}
          </button>
        </div>
      </form>
    </dialog>
  );
}
