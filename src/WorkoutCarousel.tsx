import { ArrowRight, Check } from 'lucide-react';
import { useImperativeHandle, useRef, type Ref, type ReactNode } from 'react';
import { carouselWorkouts, templateKey, type Rotation } from './workouts';
import type { TrainingProgram } from './importing/model';
import type { CardCompletion } from './auto-selection';
import type { Plan } from './templates';
export interface CarouselHandle {
  select: (index: number) => void;
}
/** The other week a swipe can wrap into, so its peeking cards show their own week. */
export interface NeighborWeek {
  week: number;
  completions: Record<string, CardCompletion>;
}
interface Props {
  neighbors?: { previous: NeighborWeek; next: NeighborWeek };
  completions?: Record<string, CardCompletion>;
  dayOverrides?: Record<string, number>;
  children?: ReactNode;
  ref?: Ref<CarouselHandle>;
  selected: number;
  onSelect: (index: number, wrap?: -1 | 0 | 1) => void;
  plan: Plan;
  week: string;
  rotation?: Rotation;
  program?: TrainingProgram;
  preferredIntensity?: string;
  rotationWeek?: number;
}
export function WorkoutCarousel({
  selected,
  onSelect,
  plan,
  week,
  ref,
  rotation,
  rotationWeek,
  program,
  preferredIntensity,
  children,
  dayOverrides,
  completions,
  neighbors,
}: Props) {
  const cardsFor = (cardWeek?: number) =>
    carouselWorkouts(rotation, cardWeek, program, preferredIntensity, dayOverrides);
  const workouts = cardsFor(rotationWeek);
  const count = workouts.length;
  const gesture = useRef<{
    x: number;
    y: number;
    dx: number;
    index: number | null;
    id: number;
    at: number;
    speed: number;
    reach: number;
  } | null>(null);
  const suppressClick = useRef(false);
  const stack = useRef<HTMLDivElement>(null);
  // The finger drives CSS variables directly, so dragging never re-renders React.
  const drag = (dx: number | null, reach = 1) => {
    const element = stack.current;
    if (!element) return;
    element.classList.toggle('is-dragging', dx !== null);
    // Pulling the previous card in lifts it above the next one.
    element.classList.toggle('to-previous', (dx ?? 0) > 0);
    const x = Math.max(-reach, Math.min(reach, dx ?? 0));
    element.style.setProperty('--drag-x', `${x}px`);
    element.style.setProperty('--tilt', `${(x / reach) * 6}deg`);
    element.style.setProperty('--pull-next', String(Math.max(0, -x / reach)));
    element.style.setProperty('--pull-previous', String(Math.max(0, x / reach)));
  };
  const choose = (index: number, wrap = false) => {
    drag(null);
    onSelect((index + count) % count, wrap ? (index < 0 ? -1 : index >= count ? 1 : 0) : 0);
  };
  useImperativeHandle(ref, () => ({ select: (index: number) => choose(index) }));
  return (
    <div className="carousel-shell playing-stack-shell">
      <div
        ref={stack}
        className="carousel playing-stack"
        role="region"
        aria-roledescription="carousel"
        aria-label="Workout selection"
        tabIndex={0}
        onKeyDown={(e) => {
          if ((e.target as HTMLElement).closest('.home-card-controls')) return;
          if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
            e.preventDefault();
            choose(selected + (e.key === 'ArrowRight' ? 1 : -1), true);
          }
        }}
        onPointerDown={(e) => {
          if (e.button !== 0 || (e.target as HTMLElement).closest('.home-card-controls')) return;
          if (e.pointerType === 'mouse') e.preventDefault();
          suppressClick.current = false;
          const card = (e.target as HTMLElement).closest<HTMLElement>('[data-card-index]');
          gesture.current = {
            x: e.clientX,
            y: e.clientY,
            dx: 0,
            index: card ? Number(card.dataset.cardIndex) : null,
            id: e.pointerId,
            at: e.timeStamp,
            speed: 0,
            reach: e.currentTarget.clientWidth * 0.5 || 180,
          };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const g = gesture.current;
          if (!g || g.id !== e.pointerId) return;
          const dx = e.clientX - g.x;
          g.speed = (dx - g.dx) / Math.max(16, e.timeStamp - g.at);
          g.dx = dx;
          g.at = e.timeStamp;
          if (Math.abs(g.dx) > Math.abs(e.clientY - g.y)) drag(g.dx, g.reach);
        }}
        onPointerUp={(e) => {
          const g = gesture.current;
          if (!g) return;
          gesture.current = null;
          suppressClick.current = Math.abs(g.dx) > 8;
          drag(null);
          // A short, quick flick counts like a long drag.
          const flick =
            Math.abs(g.dx) > 24 && g.speed * Math.sign(g.dx) > 0.5 && e.timeStamp - g.at < 80;
          if ((Math.abs(g.dx) > 45 || flick) && Math.abs(g.dx) > Math.abs(e.clientY - g.y))
            choose(selected + (g.dx < 0 ? 1 : -1), true);
          else if (
            Math.abs(g.dx) < 8 &&
            Math.abs(e.clientY - g.y) < 8 &&
            g.index !== null &&
            g.index !== selected
          )
            choose(
              count > 2 && g.index === count - 1 && selected === 0
                ? -1
                : g.index === 0 && selected === count - 1
                  ? count
                  : g.index,
              true,
            );
          if (e.currentTarget.hasPointerCapture(e.pointerId))
            e.currentTarget.releasePointerCapture(e.pointerId);
        }}
        onPointerCancel={() => {
          gesture.current = null;
          drag(null);
        }}
      >
        {workouts.map((current, index) => {
          const distance = (index - selected + count) % count;
          const position =
            distance === 0
              ? 'front'
              : distance === 1
                ? 'next'
                : distance === count - 1
                  ? 'previous'
                  : 'back';
          const neighbor =
            position === 'next' && index === 0 && selected === count - 1
              ? neighbors?.next
              : position === 'previous' && index === count - 1 && selected === 0
                ? neighbors?.previous
                : undefined;
          const neighborCards = neighbor && cardsFor(neighbor.week);
          const card =
            (position === 'next' ? neighborCards?.[0] : neighborCards?.at(-1)) || current;
          const cardWeek = neighbor?.week ?? rotationWeek;
          const done = (neighbor?.completions ?? completions)?.[card.key];
          const session = rotation?.sessions.find(
            (s) => s.week === cardWeek && s.workout === card.key,
          );
          const rows = card.templateKey
            ? plan[card.templateKey] || []
            : rotation
              ? session
                ? plan[session.key] || []
                : []
              : plan[templateKey(card.key, week)] || plan[card.key] || [];
          const day = card.templateKey
            ? card.day
            : session?.day || (rotation ? 'Unscheduled' : card.day);
          const intensity =
            index === selected
              ? week
              : card.templateKey
                ? card.intensity
                : session?.intensity || week;
          const cores = rows.filter((r) => r[3]?.kind === 'core' || /^core\b/i.test(r[0])).length,
            optional = rows.filter((r) => r[3]?.optional).length;
          return (
            <article
              key={card.key}
              data-card-index={index}
              className={`workout-card stack-card stack-${position} ${distance === 0 ? 'selected' : ''} ${done?.completed ? 'is-completed' : ''}`}
              aria-label={card.name}
              aria-hidden={position === 'back' || undefined}
            >
              <button
                className="stack-card-select"
                tabIndex={position === 'back' ? -1 : 0}
                aria-current={position === 'front' ? 'true' : undefined}
                aria-label={
                  position === 'front' ? `Selected ${card.name}` : `Bring ${card.name} to front`
                }
                onClick={() => {
                  if (!suppressClick.current && index !== selected)
                    choose(
                      count > 2 && index === count - 1 && selected === 0
                        ? -1
                        : index === 0 && selected === count - 1
                          ? count
                          : index,
                      true,
                    );
                }}
              />
              <span className="stack-peek-label" aria-hidden="true">
                {done?.completed && (
                  <span className="peek-completion">
                    <Check />
                  </span>
                )}
                {card.name}
              </span>
              <div className="stack-card-top">
                <span>{day}</span>
                <span>{rotation || program?.rotation ? `Week ${cardWeek}` : 'YOUR TRAINING'}</span>
              </div>
              <div className="photo">
                <img
                  draggable={false}
                  src={`${import.meta.env.BASE_URL}photos/${card.photo}.jpg`}
                  alt={card.caption}
                />
                {done?.completed && (
                  <span
                    className="card-completion"
                    aria-label={`${card.name} completed for ${done.date}`}
                  >
                    <span className="completion-check" aria-hidden="true">
                      <Check />
                    </span>
                    <span className="completion-label">Completed</span>
                  </span>
                )}
                <span className="stack-intensity">
                  {intensity
                    ? /^(hard|heavy)$/i.test(intensity)
                      ? 'HEAVY'
                      : intensity.toUpperCase()
                    : 'UNSPECIFIED'}
                </span>
              </div>
              <div className="card-caption">
                <p className="eyebrow">{card.muscles}</p>
                <h2>{card.name}</h2>
                <div className="card-footer">
                  <span>
                    {rows.length} exercises{cores ? ` · ${cores} core` : ''}
                    {optional ? ` · ${optional} optional` : ''}
                  </span>
                  <ArrowRight />
                </div>
              </div>
              {position === 'front' && <div className="home-card-controls">{children}</div>}
            </article>
          );
        })}
      </div>
      <span className="visually-hidden" aria-live="polite">
        {workouts[selected]?.name} · {selected + 1} / {count}
      </span>
    </div>
  );
}
