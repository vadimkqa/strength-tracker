import { useCallback, useEffect, useState } from 'react';

export const BATCH = 15;

/** Show a long list in batches, extending it shortly before its end scrolls into view. */
export function useBatches(total: number, active: boolean) {
  const [shown, setShown] = useState(BATCH),
    [node, setNode] = useState<HTMLElement | null>(null);
  const more = useCallback(() => setShown((n) => n + BATCH), []);
  // Each visit starts small again.
  useEffect(() => {
    if (!active) setShown(BATCH);
  }, [active]);
  useEffect(() => {
    if (!node || shown >= total || !window.IntersectionObserver) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) more();
      },
      { root: node.closest('.page-scroll'), rootMargin: '0px 0px 800px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [node, shown, total, more]);
  return { shown, more, sentinel: setNode };
}
