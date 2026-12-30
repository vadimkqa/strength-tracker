import { weightSteps } from './weight';
import { weightUnit } from './settings';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { createContext, useLayoutEffect, useRef, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import type { Workout } from './data';
import { adjustWorkoutInput } from './workout-inputs';

function usable(input: HTMLInputElement) {
  return (
    input.isConnected &&
    !input.disabled &&
    !input.closest('[inert]') &&
    input.matches('.active-workout .set-input') &&
    getComputedStyle(input).visibility !== 'hidden'
  );
}
function adjacentInput(input: HTMLInputElement, direction: -1 | 1) {
  const fields = [
    ...(input.closest('.exercise-card')?.querySelectorAll<HTMLInputElement>('.set-input') || []),
  ].filter(usable);
  const index = fields.indexOf(input);
  return index < 0 ? null : fields[index + direction] || null;
}
export function advanceSetInput(input: HTMLInputElement, dismiss: () => void) {
  if (!usable(input)) return;
  // Let the browser scroll the new field into its real visible keyboard area.
  const next = adjacentInput(input, 1);
  if (next) next.focus();
  else {
    input.blur();
    dismiss();
  }
}
// The editing target is independent of the set selected by the workout timer.
export interface SetTarget {
  input: HTMLInputElement;
  exerciseId: string;
  setId: string;
}
export const SetEditor = createContext<{
  target: SetTarget | null;
  edit: (target: SetTarget) => void;
  dismiss: () => void;
}>({ target: null, edit: () => {}, dismiss: () => {} });
interface Props extends SetTarget {
  dismiss: () => void;
  change: (fn: (workout: Workout) => Workout) => void;
}

export function SetInputNavigation({ input, exerciseId, setId, dismiss, change }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const action = useRef<(name: string) => void>(() => {});
  const weight = input.dataset.setField === 'weight';
  const next = adjacentInput(input, 1),
    previous = adjacentInput(input, -1);
  action.current = (name) => {
    if (!usable(input) || !root.current?.parentElement?.contains(input)) return;
    if (name === 'previous' || name === 'next') {
      if (name === 'next') advanceSetInput(input, dismiss);
      else adjacentInput(input, -1)?.focus();
      return;
    }
    if (input.dataset.setField !== 'weight') return;
    // A transient iOS blur can precede touchstart. A later adjustment after
    // native Done should still work without reopening the keyboard.
    if (
      document.activeElement !== input &&
      (document.documentElement.dataset.workoutKeyboard === 'true' ||
        root.current.contains(document.activeElement))
    )
      input.focus({ preventScroll: true });
    change((w) =>
      adjustWorkoutInput(w, exerciseId, setId, Number(name) as -500 | -250 | 250 | 500),
    );
  };
  useLayoutEffect(() => {
    const strip = root.current!;
    const start = (event: TouchEvent) => {
      const button =
        event.target instanceof Element
          ? event.target.closest<HTMLButtonElement>('button[data-action]')
          : null;
      if (!button || event.touches.length !== 1) return;
      if (event.cancelable) event.preventDefault();
      event.stopPropagation();
      if (!button.disabled) flushSync(() => action.current(button.dataset.action!));
    };
    // Safari's root touch listeners may be passive; attach locally and explicitly non-passive.
    const end = (event: TouchEvent) => {
      if (
        event.cancelable &&
        event.target instanceof Element &&
        event.target.closest('button[data-action]')
      )
        event.preventDefault();
    };
    strip.addEventListener('touchstart', start, { passive: false });
    strip.addEventListener('touchend', end, { passive: false });
    return () => {
      strip.removeEventListener('touchstart', start);
      strip.removeEventListener('touchend', end);
    };
  }, []);
  const control = (name: string, label: string, text: ReactNode, disabled = false) => (
    <button
      key={name}
      type="button"
      data-action={name}
      aria-label={label}
      disabled={disabled}
      onPointerDown={(event) => {
        event.preventDefault();
        if (event.pointerType !== 'touch' && event.button === 0) action.current(name);
      }}
      onMouseDown={(event) => {
        event.preventDefault();
        if (!window.PointerEvent) action.current(name);
      }}
      onClick={(event) => {
        if (event.detail === 0) action.current(name);
      }}
    >
      {text}
    </button>
  );
  return (
    <div
      ref={root}
      className="set-input-navigation"
      role="group"
      aria-label="Set input navigation"
      data-weight-controls={weight || undefined}
    >
      <div className="set-editing-buttons">
        {weight ? (
          <div className="weight-adjustments" role="group" aria-label="Adjust focused weight">
            {weightSteps().map((delta) =>
              control(
                String(delta),
                `${delta < 0 ? 'Decrease' : 'Increase'} weight by ${Math.abs(delta) / 1000} ${weightUnit()}`,
                `${delta < 0 ? '−' : '+'}${Math.abs(delta) / 1000}`,
              ),
            )}
          </div>
        ) : null}
        {control(
          'previous',
          previous ? `Previous: ${previous.getAttribute('aria-label')}` : 'Previous field',
          weight ? (
            <ArrowLeft />
          ) : (
            <>
              <ArrowLeft /> Previous
            </>
          ),
          !previous,
        )}
        {control(
          'next',
          next ? `Next: ${next.getAttribute('aria-label')}` : 'Done entering this exercise',
          next ? (
            <>
              Next <ArrowRight />
            </>
          ) : (
            <>
              Done <Check />
            </>
          ),
        )}
      </div>
    </div>
  );
}
