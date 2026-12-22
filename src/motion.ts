import { useLayoutEffect, useRef, type RefObject } from 'react';

export const EASE_OUT = 'cubic-bezier(.22, 1, .36, 1)';
const reducedMotion = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * Slide the page in whenever the view changes, without remounting it.
 * Nothing is left on the element afterwards: a lingering transform would capture fixed controls.
 */
export function usePageTransition(ref: RefObject<HTMLElement | null>, view: string, order: number) {
  const previous = useRef({ view, order });
  useLayoutEffect(() => {
    const from = previous.current;
    previous.current = { view, order };
    const element = ref.current;
    if (from.view === view || !element?.animate || reducedMotion()) return;
    // The active workout holds fixed controls, so it may only fade.
    const shift = element.classList.contains('active-workout')
      ? null
      : order > from.order
        ? 'translateX(28px)'
        : order < from.order
          ? 'translateX(-28px)'
          : 'translateY(12px)';
    const animation = element.animate(
      [
        { opacity: 0, ...(shift ? { transform: shift } : {}) },
        { opacity: 1, ...(shift ? { transform: 'none' } : {}) },
      ],
      { duration: 260, easing: EASE_OUT },
    );
    return () => animation.cancel();
  }, [ref, view, order]);
}
