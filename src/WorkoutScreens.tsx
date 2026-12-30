import { weightUnit } from './settings';
import { Check, Dumbbell, Flag, Play, Square, Timer } from 'lucide-react';
import { SetEditor, type SetTarget } from './SetInputNavigation';
import { TimerBubble } from './TimerBubble';
import { useDndContext } from '@dnd-kit/core';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Workout } from './data';
import {
  findSet,
  isDoubleTap,
  logSelected,
  pendingLogs,
  restTarget,
  startSet,
  stopSet,
  stopwatch,
  validLog,
} from './controller';
import { useWakeLock } from './useWakeLock';
import { haptic } from './native';
import { barWeight, platesPerSide, usesBarbell } from './plates';
import { weightValue } from './weight';
interface Props {
  workout: Workout;
  now: number;
  change: (fn: (w: Workout) => Workout) => void;
  finish: () => void;
  children: ReactNode;
}
export function WorkoutScreens({ workout: w, now, change, finish, children }: Props) {
  const { active: sorting } = useDndContext();
  const c = w.controller!;
  const [target, setTarget] = useState<SetTarget | null>(null);
  const dismiss = () => setTarget(null);
  const origin = useRef<{ x: number; y: number } | null>(null);
  const busy = useRef(0);
  const swallowClick = useRef(false);
  // Slide only between tabs: the page transition already covers opening the workout.
  const opened = useRef(c.screen);
  const switched = useRef(false);
  if (c.screen !== opened.current) switched.current = true;
  useWakeLock(true);
  const target_s = restTarget(w);
  const rested = target_s ? Math.max(0, now - c.phaseStarted) / (target_s * 1000) : 0;
  const restOver = rested >= 1;
  // Buzz only when the target is crossed on screen, not when reopening long after it.
  const counting = useRef(false);
  useEffect(() => {
    if (restOver && counting.current) haptic('warning');
    counting.current = !!target_s && !restOver;
  }, [restOver, target_s]);
  const screen = (value: 'exercises' | 'timer') => {
    dismiss();
    change((w) => {
      w.controller!.screen = value;
      return w;
    });
  };
  const pointer = c.phase === 'set' ? c.running : c.selected;
  const ex = w.exercises.find((e) => e.id === pointer?.exerciseId);
  const set = findSet(w, pointer);
  const index = ex?.sets.findIndex((s) => s.id === pointer?.setId) ?? -1;
  const load = set ? weightValue(set.weight) : null;
  const plates = load !== null && ex && usesBarbell(ex.name) ? platesPerSide(load) : null;
  const pending = pendingLogs(w);
  const label =
    c.phase === 'set'
      ? 'STOP SET'
      : pending.length && !c.selected
        ? 'COMPLETE LOGGING'
        : !c.selected
          ? 'FINISH WORKOUT'
          : set?.done || set?.skipped
            ? 'SELECT UNFINISHED SET'
            : c.phase === 'warmup'
              ? 'START SET'
              : 'START NEXT SET';
  return (
    <div
      className={`workout-controller ${sorting ? 'exercise-sorting' : ''}`}
      onClickCapture={(event) => {
        if (swallowClick.current) {
          event.preventDefault();
          event.stopPropagation();
          swallowClick.current = false;
          return;
        }
        // Clear after activation so removing controls cannot move a tap target mid-press.
        if (
          event.target instanceof Element &&
          !event.target.closest('.set-input,.set-input-navigation')
        )
          dismiss();
      }}
      onPointerDown={(e) => {
        if (sorting) {
          origin.current = null;
          return;
        }
        if (
          (e.target as HTMLElement).closest(
            'input,textarea,select,button,a,summary,[contenteditable=true]',
          ) &&
          !(e.target as HTMLElement).closest('.exercise-toggle,.exercise-chevron')
        ) {
          origin.current = null;
          return;
        }
        origin.current = { x: e.clientX, y: e.clientY };
      }}
      onPointerCancel={() => (origin.current = null)}
      onPointerUp={(e) => {
        if (sorting) {
          origin.current = null;
          return;
        }
        const p = origin.current;
        origin.current = null;
        if (!p) return;
        const dx = e.clientX - p.x,
          dy = e.clientY - p.y;
        if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.4) {
          swallowClick.current = true;
          setTimeout(() => {
            swallowClick.current = false;
          }, 0);
          screen(dx < 0 ? 'timer' : 'exercises');
        }
      }}
    >
      <div className="workout-navigation">
        <div className="workout-screen-tabs" role="tablist" aria-label="Workout screens">
          {(['exercises', 'timer'] as const).map((s) => (
            <button
              key={s}
              role="tab"
              id={`workout-tab-${s}`}
              aria-controls={`workout-panel-${s}`}
              aria-selected={c.screen === s}
              onClick={() => screen(s)}
            >
              {s === 'timer' ? <Timer /> : <Dumbbell />} {s.toUpperCase()}
            </button>
          ))}
        </div>
      </div>
      {pending.length > 0 && (
        <aside className="notice" role="alert">
          Set timing saved. Enter valid weight and positive reps for {pending.length} stopped set
          {pending.length === 1 ? '' : 's'} to complete logging.
          <button
            onClick={() => {
              change((w) => {
                w.controller!.screen = 'exercises';
                for (const e of w.exercises)
                  if (e.sets.some((s) => s.needsLogging))
                    w.controller!.exerciseCards = { ...w.controller!.exerciseCards, [e.id]: true };
                return w;
              });
              requestAnimationFrame(() =>
                document.querySelector('.needs-logging')?.scrollIntoView({ block: 'center' }),
              );
            }}
          >
            Enter missing weight/reps
          </button>
        </aside>
      )}
      <section
        key={c.screen}
        className={`workout-panel ${switched.current ? 'switched' : ''}`}
        role="tabpanel"
        id={`workout-panel-${c.screen}`}
        aria-labelledby={`workout-tab-${c.screen}`}
      >
        {c.screen === 'exercises' ? (
          <SetEditor.Provider value={{ target, edit: setTarget, dismiss }}>
            {children}
          </SetEditor.Provider>
        ) : (
          <div className="timer-screen">
            <p className="eyebrow" aria-label="Current phase">
              {c.phase === 'warmup' ? 'Warm-up' : c.phase === 'set' ? 'Set' : 'Rest'}
            </p>
            <div className="stopwatch" role="timer" aria-label="Phase stopwatch">
              {stopwatch(now - c.phaseStarted)}
            </div>
            {target_s && (
              <div className={`rest-target ${restOver ? 'over' : ''}`}>
                <progress max={1} value={Math.min(1, rested)} aria-label="Planned rest" />
                <p role="status">
                  {restOver ? 'Rest complete' : `Planned rest ${stopwatch(target_s * 1000)}`}
                </p>
              </div>
            )}
            <h2>{ex?.name || 'All sets finished'}</h2>
            <p className="muted">
              {set
                ? `Set ${set.prescription ? (set.prescription.number ?? '?') : index + 1}`
                : 'Finish when you are ready'}
            </p>
            {set && !set.done && !set.skipped && load !== null && Number(set.reps) > 0 && (
              <div className="next-load">
                <strong>
                  {set.weight} {weightUnit()} × {set.reps}
                </strong>
                {plates && (
                  <span>
                    {plates.length
                      ? `Per side: ${plates.join(' + ')} ${weightUnit()} · ${barWeight()} ${weightUnit()} bar`
                      : `Empty ${barWeight()} ${weightUnit()} bar`}
                  </span>
                )}
              </div>
            )}
            <p className="eyebrow">TOTAL WORKOUT</p>
            <strong className="total-stopwatch" aria-label="Total workout duration">
              {stopwatch(now - w.started)}
            </strong>
            <p className="muted">
              {c.phase === 'rest'
                ? 'Rest counts up until you start the next set.'
                : set?.done || set?.skipped
                  ? 'SELECT UNFINISHED SET'
                  : c.phase === 'warmup'
                    ? 'Warm up at your own pace. Start when ready.'
                    : 'Stop when this set is finished.'}
            </p>
          </div>
        )}
      </section>
      {c.screen === 'exercises' && (
        <TimerBubble
          restOver={restOver}
          controller={c}
          now={now}
          save={(position) =>
            change((w) => {
              w.controller!.bubblePosition = position;
              return w;
            })
          }
        />
      )}
      <div className="workout-action-slot">
        <div className="workout-floating-action">
          {c.screen === 'exercises' && c.phase !== 'set' && set && !set.done && !set.skipped && (
            <button
              type="button"
              className="quick-log"
              aria-label="Log set without timing"
              disabled={!validLog(set) || !!set.needsLogging}
              onClick={() => {
                const time = Date.now();
                if (isDoubleTap(time, busy.current, 650)) return;
                busy.current = time;
                haptic('success');
                change((w) => logSelected(w, time));
              }}
            >
              <Check /> LOG
            </button>
          )}
          <button
            className="primary"
            onClick={() => {
              if (label === 'FINISH WORKOUT') {
                finish();
                return;
              }
              const time = Date.now();
              if (isDoubleTap(time, busy.current, 650)) return;
              busy.current = time;

              if (label === 'COMPLETE LOGGING' || label === 'SELECT UNFINISHED SET') {
                screen('exercises');
                return;
              }
              haptic('medium');
              change((w) => (w.controller!.phase === 'set' ? stopSet(w, time) : startSet(w, time)));
            }}
          >
            {label === 'STOP SET' ? (
              <Square />
            ) : /^START/.test(label) ? (
              <Play />
            ) : label === 'FINISH WORKOUT' ? (
              <Flag />
            ) : null}{' '}
            {label}
          </button>
        </div>
      </div>
    </div>
  );
}
