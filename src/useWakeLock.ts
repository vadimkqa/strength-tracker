import { useEffect } from 'react';

/** Keep the screen on during a workout where the browser supports it. */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !navigator.wakeLock) return;
    let lock: WakeLockSentinel | undefined,
      done = false;
    const request = async () => {
      if (document.visibilityState !== 'visible' || (lock && !lock.released)) return;
      try {
        const next = await navigator.wakeLock.request('screen');
        if (done) void next.release();
        else lock = next;
      } catch {
        /* Low battery or policy: the workout works without it. */
      }
    };
    // The browser drops the lock whenever the app is backgrounded.
    document.addEventListener('visibilitychange', request);
    void request();
    return () => {
      done = true;
      document.removeEventListener('visibilitychange', request);
      void lock?.release().catch(() => {});
    };
  }, [active]);
}
