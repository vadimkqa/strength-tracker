import { useEffect } from 'react';
/** Leave native keyboard panning to Safari. Handle only a shrinking layout viewport. */
export function useKeyboardViewport() {
  useEffect(() => {
    let release: ReturnType<typeof setTimeout> | undefined;
    const root = document.documentElement;
    const editing = () =>
      document.activeElement instanceof HTMLElement &&
      !!document.activeElement.closest('.active-workout') &&
      document.activeElement.matches(
        'input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file]):not([type=button]):not([type=submit]),textarea,select,[contenteditable=true]',
      );
    let layoutHeight = window.innerHeight;
    const revealClippedRow = () => {
      const previous = layoutHeight;
      layoutHeight = window.innerHeight;
      const field = document.activeElement;
      // Visual viewport panning, repeated resize events and ordinary taps need no scroll.
      if (layoutHeight >= previous || !field?.matches('.active-workout .set-input')) return;
      const controls = field.closest('[data-set-id]')?.querySelector('.set-input-navigation');
      const bottom = (controls || field).getBoundingClientRect().bottom;
      if (bottom > layoutHeight - 8 && field.getBoundingClientRect().top >= 0)
        field.closest('.page-scroll')?.scrollBy(0, Math.ceil(bottom - layoutHeight + 8));
    };
    const update = () => {
      clearTimeout(release);
      if (editing()) {
        if (root.dataset.workoutKeyboard !== 'true') {
          root.dataset.workoutKeyboard = 'true';
          // One-way notification for the existing timer bubble; the editing strip does not subscribe.
          window.dispatchEvent(new Event('workout-viewport-change'));
        }
      } else if (!document.hidden)
        release = setTimeout(() => {
          if (!editing() && !document.hidden) {
            delete root.dataset.workoutKeyboard;
            window.dispatchEvent(new Event('workout-viewport-change'));
          }
        }, 250);
    };
    for (const event of ['focusin', 'focusout', 'pageshow']) window.addEventListener(event, update);
    window.visualViewport?.addEventListener('resize', revealClippedRow);
    document.addEventListener('visibilitychange', update);
    update();
    return () => {
      clearTimeout(release);
      for (const event of ['focusin', 'focusout', 'pageshow'])
        window.removeEventListener(event, update);
      window.visualViewport?.removeEventListener('resize', revealClippedRow);
      document.removeEventListener('visibilitychange', update);
      delete root.dataset.workoutKeyboard;
    };
  }, []);
}
