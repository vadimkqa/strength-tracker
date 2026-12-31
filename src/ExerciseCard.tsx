import { findExercise } from './exercise-library';
import { trainingZone, weightUnit } from './settings';
import { Check, ChevronDown, Minus, Pencil, Play, Plus, SkipForward } from 'lucide-react';
import { EquipmentControls } from './EquipmentControls';
import { ExerciseDialog } from './ExerciseDialog';
import { exerciseInsights, newRecords } from './exercise-insights';
import { equipmentName, performanceKey, recordIdentity, initialVariant } from './equipment';
import { ExerciseProgression, WorkoutContext } from './ProgressionViews';
import { normalizedWeight, weightDraft, weightValue } from './weight';
import { advanceSetInput, SetEditor, SetInputNavigation } from './SetInputNavigation';
import { removeLiveSet } from './live-sets';
import { useState, useContext, useMemo } from 'react';
import type { Exercise, Workout } from './data';
import { cardExpanded, exerciseComplete, toggleExerciseCard } from './exercise-cards';
import { positions, selectSet, skipSet, reconcile, validLog } from './controller';
import { exerciseIdentity, addPerformanceSet, setNumber, switchEquipment } from './performance';
import { repsLabel } from './prescriptions';
import type { ExerciseSortControls } from './SortableWorkout';
interface Props {
  sort?: ExerciseSortControls;
  workout: Workout;
  exercise: Exercise;
  change: (fn: (w: Workout) => Workout) => void;
}
const photos: Record<string, string> = {
  [exerciseIdentity('Bench Press')]: 'bench',
  [exerciseIdentity('Pull-ups')]: 'pullups',
  [exerciseIdentity('Leg Press')]: 'legs',
};
export function ExerciseCard({ workout: w, exercise: e, change, sort }: Props) {
  const [editing, setEditing] = useState(false),
    [naming, setNaming] = useState(false);
  const context = useContext(WorkoutContext);
  const { target, edit: editField, dismiss } = useContext(SetEditor);
  const open = cardExpanded(w, e),
    complete = exerciseComplete(w, e),
    running = w.controller?.running?.exerciseId === e.id;
  const selected =
    (w.controller?.running?.exerciseId || w.controller?.selected?.exerciseId) === e.id;
  const skipped = e.skipped || e.sets.some((s) => s.skipped);
  const image =
    e.imageUrl ||
    (photos[exerciseIdentity(e.name)]
      ? `${import.meta.env.BASE_URL}photos/${photos[exerciseIdentity(e.name)]}.jpg`
      : undefined);
  const [brokenImage, setBrokenImage] = useState('');
  const bodyId = `exercise-body-${e.id}`;
  const history = context?.data.history,
    insightKey = performanceKey(e);
  const guide = findExercise(e.name);
  const insights = useMemo(
    // Only an open card shows them.
    () => (open && history ? exerciseInsights(history, insightKey) : null),
    [open, history, insightKey],
  );
  const records = newRecords(e, insightKey, insights?.best ?? null);
  function modify(fn: (exercise: Exercise, w: Workout) => void) {
    change((w) => {
      const exercise = w.exercises.find((x) => x.id === e.id);
      if (!exercise) throw Error('Exercise no longer exists.');
      fn(exercise, w);
      return w;
    });
  }
  function set(
    id: string,
    fn: (set: Exercise['sets'][number], exercise: Exercise, w: Workout) => void,
  ) {
    modify((e, w) => {
      const s = e.sets.find((s) => s.id === id);
      if (!s) throw Error('Set no longer exists.');
      fn(s, e, w);
    });
  }
  const toggle = () => change((w) => toggleExerciseCard(w, e.id));
  function rename(name: string, rest: number | null) {
    modify((e) => {
      const next = name.trim() || e.name;
      if (exerciseIdentity(next) !== exerciseIdentity(e.name)) {
        if (
          (context?.data.equipment?.[recordIdentity(e)] &&
            e.sets.some((s) => s.done || s.timing || s.needsLogging)) ||
          w.controller?.running?.exerciseId === e.id
        )
          throw Error('Keep the exercise name for logged or running equipment sets.');
        delete e.variantId;
        e.sets.forEach((s) => delete s.variantId);
        e.exerciseKey = exerciseIdentity(next);
        delete e.previousPerformance;
        const group = context?.data.equipment?.[e.exerciseKey];
        if (group && context) switchEquipment(w, e, initialVariant(group), context.data.history);
      }
      e.name = next;
      // An empty field keeps the current rest, as before.
      if (rest !== null) e.rest = rest;
    });
  }
  function logSet(id: string) {
    set(id, (s, e, w) => {
      if (w.controller?.running?.setId === s.id) throw Error('Use STOP SET to preserve timing.');
      if (!s.done && !validLog(s))
        throw Error(
          'Enter valid weight (use 0 for bodyweight) and positive whole-number reps first.',
        );
      s.done = !s.done;
      s.needsLogging = false;
      s.skipped = false;
      if (s.done && w.controller!.selected?.setId === s.id)
        w.controller!.selected = positions(w)[0] || null;
      if (!s.done) selectSet(w, { exerciseId: e.id, setId: s.id! });
    });
  }
  return (
    <section
      className={`card exercise exercise-card ${selected ? 'active-exercise' : ''} ${complete ? 'exercise-completed' : ''}`}
      data-exercise-id={e.id}
    >
      <div className="exercise-card-header">
        <h3 className="exercise-heading" aria-label={e.name}>
          <button
            {...sort?.attributes}
            {...sort?.listeners}
            ref={sort?.ref}
            className={`exercise-toggle ${sort ? 'sortable-exercise-title' : ''}`}
            title={sort ? 'Hold to reorder. Keyboard move controls are in Set options.' : undefined}
            onContextMenu={sort ? (event) => event.preventDefault() : undefined}
            aria-label={`${e.name} details`}
            aria-expanded={open}
            aria-controls={bodyId}
            onClick={toggle}
          >
            {image && brokenImage !== image && (
              <img
                className="exercise-thumbnail"
                src={image}
                alt=""
                onError={() => setBrokenImage(image)}
                loading="lazy"
                draggable={false}
              />
            )}
            <span className="exercise-card-title">
              <span className="exercise-card-name">{e.name}</span>
              <span className="exercise-card-meta">
                {e.sets.length ? `${e.sets.length} Sets` : 'Sets unspecified'}
                {e.rest !== null ? ` · ${e.rest}s rest` : ''}
                {e.exerciseIntensity ? ` · ${e.exerciseIntensity}` : ''}
                {e.optional ? ' · Optional' : ''}
              </span>
            </span>
            {complete ? (
              <span className="exercise-completion" role="img" aria-label={`${e.name} completed`}>
                <Check />
              </span>
            ) : skipped ? (
              <span
                className="exercise-skipped"
                role="img"
                aria-label={`${e.name} has skipped sets`}
              >
                <SkipForward />
              </span>
            ) : null}
          </button>
        </h3>
        <button
          className="exercise-edit"
          aria-label={`Edit ${e.name}`}
          aria-expanded={editing}
          onClick={() => setEditing(!editing)}
        >
          <Pencil />
        </button>
        <button
          className="exercise-chevron"
          aria-label={`${open ? 'Collapse' : 'Expand'} ${e.name}`}
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={toggle}
        >
          <ChevronDown className={open ? 'chevron-open' : ''} />
        </button>
      </div>
      <EquipmentControls
        exercise={e}
        editing={editing}
        edit={() => {
          setEditing(false);
          setNaming(true);
        }}
      />
      {naming && (
        <ExerciseDialog
          title="Edit exercise"
          action="Save"
          name={e.name}
          rest={e.rest}
          submit={rename}
          close={() => setNaming(false)}
        />
      )}
      <div
        id={bodyId}
        className={`exercise-collapse ${open ? 'expanded' : ''}`}
        inert={!open}
        aria-hidden={!open}
      >
        <div className="exercise-content">
          <ExerciseProgression key={performanceKey(e)} workout={w} exercise={e} />
          <div
            className="setrow performance-row set-head"
            aria-label={`${e.name} set logging columns`}
          >
            <span>SET</span>
            <span>REPS</span>
            <span>WEIGHT ({weightUnit().toUpperCase()})</span>
            <span>ACTION</span>
          </div>
          {e.sets.map((s, index) => {
            const active = running && w.controller!.running!.setId === s.id;
            const chosen = w.controller!.selected?.setId === s.id || active;
            const previousNumber = setNumber(s, index),
              previous =
                previousNumber === null ? undefined : e.previousPerformance?.sets[previousNumber];
            return (
              <div
                className={`setrow performance-row ${s.done ? 'done' : ''} ${s.skipped ? 'skipped' : ''} ${s.needsLogging ? 'needs-logging' : ''} ${chosen ? 'active-set' : ''}`}
                key={s.id}
                data-set-id={s.id}
              >
                <span className="set-number">
                  {s.prescription ? (s.prescription.number ?? '?') : index + 1}
                </span>
                {(['reps', 'weight'] as const).map((field) => (
                  <input
                    className="set-input"
                    key={field}
                    aria-label={`${field === 'weight' ? 'Weight' : 'Reps'} ${e.name} set ${index + 1}`}
                    type={field === 'weight' ? 'text' : 'number'}
                    data-set-field={field}
                    aria-invalid={
                      field === 'weight' && s.weight !== '' && weightValue(s.weight) === null
                        ? true
                        : undefined
                    }
                    inputMode={field === 'weight' ? 'decimal' : 'numeric'}
                    enterKeyHint={
                      field === 'weight' && index === e.sets.length - 1 ? 'done' : 'next'
                    }
                    onFocus={(event) =>
                      editField({ input: event.currentTarget, exerciseId: e.id, setId: s.id! })
                    }
                    onKeyDown={(event) => {
                      if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
                      event.preventDefault();
                      event.stopPropagation();
                      advanceSetInput(event.currentTarget, dismiss);
                    }}
                    min="0"
                    step={field === 'reps' ? '1' : undefined}
                    value={s[field]}
                    onChange={(event) =>
                      set(s.id!, (s) => {
                        s.entered = { ...s.entered, [field]: true };
                        s[field] =
                          field === 'weight' ? weightDraft(event.target.value) : event.target.value;
                        if (s.done && !validLog(s)) {
                          s.done = false;
                          s.needsLogging = true;
                        }
                      })
                    }
                    onBlur={() => {
                      if (field === 'weight')
                        set(s.id!, (entry) => {
                          const normalized = normalizedWeight(entry.weight);
                          if (normalized !== null) entry.weight = normalized;
                        });
                      requestAnimationFrame(() => change((w) => w));
                    }}
                  />
                ))}
                <button
                  className={`check set-action ${active ? 'in-progress' : s.done ? 'done' : s.skipped ? 'set-skipped' : 'pending'}`}
                  aria-label={`${active ? 'In progress' : s.done ? 'Undo' : s.skipped ? 'Include' : 'Select'} ${e.name} set ${index + 1}`}
                  aria-busy={active || undefined}
                  aria-pressed={!active && !s.done && !s.skipped ? chosen : undefined}
                  onClick={() => {
                    if (active) {
                      change((w) => {
                        w.controller!.screen = 'timer';
                        return w;
                      });
                      return;
                    }
                    if (s.done) {
                      logSet(s.id!);
                      return;
                    }
                    set(s.id!, (s, e, w) => {
                      s.skipped = false;
                      selectSet(w, { exerciseId: e.id, setId: s.id! });
                    });
                  }}
                >
                  {active ? (
                    <span className="set-spinner" role="status" aria-label="Set in progress" />
                  ) : s.done ? (
                    <Check />
                  ) : s.skipped ? (
                    <SkipForward />
                  ) : (
                    <Play />
                  )}
                </button>
                {open && target?.exerciseId === e.id && target.setId === s.id && (
                  <SetInputNavigation {...target} dismiss={dismiss} change={change} />
                )}
                <div className="set-details">
                  {s.weight !== '' && weightValue(s.weight) === null && (
                    <small className="weight-entry-error" role="status">
                      Use 0 or positive {weightUnit()} with up to 3 decimal places.
                    </small>
                  )}
                  {context &&
                    (s.done || s.timing || s.needsLogging) &&
                    equipmentName(context.data, e, s) && (
                      <small className="equipment-tag">{equipmentName(context.data, e, s)}</small>
                    )}
                  {performanceKey(e, s) === performanceKey(e) && (
                    <span className="previous-set">
                      {previous
                        ? `Last: ${previous.weight} ${weightUnit()} × ${previous.reps}`
                        : 'No previous performance'}
                    </span>
                  )}
                  {records.has(s) && <strong className="set-record">New PR</strong>}
                  {s.skipped && <small className="set-skip-label">Skipped · not completed</small>}
                  {s.prescription && (
                    <small className="prescription-per-set">
                      Set {s.prescription.number ?? '?'}: {repsLabel(s.prescription)} reps
                      {s.prescription.effort ? ` · ${s.prescription.effort}` : ''}
                      {s.prescription.targetWeight &&
                        ` · ${s.prescription.targetWeight.value} ${s.prescription.targetWeight.unit}`}
                      {s.prescription.targetRpe != null && ` · RPE ${s.prescription.targetRpe}`}
                      {s.prescription.targetRir != null && ` · RIR ${s.prescription.targetRir}`}
                      {s.prescription.restSeconds != null &&
                        ` · Rest ${s.prescription.restSeconds}s`}
                    </small>
                  )}
                </div>
              </div>
            );
          })}
          {!e.sets.length && (
            <p className="muted">
              Set count unspecified. Add sets only as you choose to perform them.
            </p>
          )}
          {e.targetReps && <p className="muted prescription">Target: {e.targetReps} reps</p>}
          {e.groupLabel && <p className="eyebrow">{e.groupLabel}</p>}
          {e.alternatives?.length ? (
            <p className="muted">Alternatives: {e.alternatives.join(' OR ')}</p>
          ) : null}
          {insights?.best && (
            <details className="exercise-insights">
              <summary>
                Best {insights.best.weight} {weightUnit()} × {insights.best.reps}
              </summary>
              <ul aria-label={`Recent sessions of ${e.name}`}>
                {insights.recent.map((session, i) => (
                  <li key={i}>
                    <time>
                      {new Date(session.at).toLocaleDateString(undefined, {
                        timeZone: trainingZone(),
                        day: 'numeric',
                        month: 'short',
                      })}
                    </time>
                    <span>{session.sets.map((s) => `${s.weight} × ${s.reps}`).join(' · ')}</span>
                  </li>
                ))}
              </ul>
            </details>
          )}
          <div className="exercise-card-footer">
            {guide && (
              <details className="exercise-guide">
                <summary>How to do it</summary>
                <p>
                  Trains {guide.main.join(' and ').toLowerCase()}
                  {guide.assist.length > 0 &&
                    `, with help from ${guide.assist.join(' and ').toLowerCase()}`}
                  .
                </p>
                <ol>
                  {guide.steps.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
              </details>
            )}
            {e.notes && (
              <details className="prescription-notes">
                <summary>Plan notes</summary>
                <p>{e.notes}</p>
              </details>
            )}
            <details className="set-options">
              <summary aria-label={`Set options for ${e.name}`}>Set options</summary>
              <div className="exercise-tools">
                {sort && (
                  <>
                    <button
                      disabled={sort.index === 0}
                      aria-label={`Move ${e.name} up`}
                      onClick={() => sort.move(-1)}
                    >
                      Move up
                    </button>
                    <button
                      disabled={sort.index === sort.count - 1}
                      aria-label={`Move ${e.name} down`}
                      onClick={() => sort.move(1)}
                    >
                      Move down
                    </button>
                  </>
                )}
                <button
                  onClick={() =>
                    modify((e, w) => {
                      const target =
                        e.sets.find((s) => !s.done && !s.skipped && !s.needsLogging) || e.sets[0];
                      if (target) selectSet(w, { exerciseId: e.id, setId: target.id! });
                    })
                  }
                >
                  Select exercise
                </button>
                <button
                  onClick={() =>
                    modify((e, w) => {
                      if (w.controller?.running?.exerciseId === e.id)
                        throw Error('Stop the active set first.');
                      e.skipped = !e.skipped;
                      for (const s of e.sets)
                        if (!s.done) {
                          s.skipped = e.skipped;
                          s.needsLogging = false;
                        }
                      w.controller!.selected = positions(w)[0] || null;
                      if (!e.skipped && e.sets.length)
                        w.controller!.selected = {
                          exerciseId: e.id,
                          setId: (e.sets.find((s) => !s.done)?.id || e.sets[0]?.id)!,
                        };
                      reconcile(w);
                    })
                  }
                >
                  {e.skipped ? 'Include exercise' : 'Skip exercise'}
                </button>
              </div>
              {e.sets.map((s, index) => (
                <div className="set-option-row" key={s.id}>
                  <span>Set {s.prescription ? (s.prescription.number ?? '?') : index + 1}</span>
                  <button
                    aria-label={`${s.done ? 'Mark incomplete' : 'Complete'} ${e.name} set ${index + 1}`}
                    disabled={running && w.controller?.running?.setId === s.id}
                    onClick={() => logSet(s.id!)}
                  >
                    {s.done ? 'Undo' : 'Mark logged'}
                  </button>
                  <button
                    className="skip-set"
                    aria-label={`${s.skipped ? 'Include' : 'Skip'} ${e.name} set ${index + 1}`}
                    disabled={running && w.controller?.running?.setId === s.id}
                    onClick={() =>
                      set(s.id!, (s, e, w) => {
                        if (s.skipped) {
                          s.skipped = false;
                          selectSet(w, { exerciseId: e.id, setId: s.id! });
                        } else skipSet(w, { exerciseId: e.id, setId: s.id! });
                      })
                    }
                  >
                    {s.skipped ? 'Include' : 'Skip'}
                  </button>
                </div>
              ))}
            </details>
          </div>
          <div className="set-adjust compact-set-adjust live-set-controls">
            <button
              aria-label={`Remove set from ${e.name}`}
              disabled={e.sets.length <= 1}
              onClick={() => {
                const last = e.sets.at(-1)!;
                const protectedSet =
                  last.done || last.needsLogging || w.controller?.running?.setId === last.id;
                if (
                  protectedSet &&
                  !confirm(
                    'Remove this logged or active set? A running set will be stopped. Its log and timing will remain in the session backup.',
                  )
                )
                  return;
                change((w) => removeLiveSet(w, e.id, true));
              }}
            >
              <Minus /> Remove set
            </button>
            <button
              type="button"
              className="keyboard-dismiss"
              aria-label={`Done editing ${e.name}`}
              onPointerDown={(event) => event.preventDefault()}
              onClick={() => {
                if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
              }}
            >
              Done editing
            </button>
            <button
              aria-label={`Add set to ${e.name}`}
              disabled={e.sets.length >= 12}
              onClick={() =>
                modify((e, w) => {
                  addPerformanceSet(e);
                  const added = e.sets.at(-1)!;
                  added.id = crypto.randomUUID();
                  if (!w.controller!.selected)
                    w.controller!.selected = { exerciseId: e.id, setId: added.id };
                })
              }
            >
              <Plus /> Add set
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
