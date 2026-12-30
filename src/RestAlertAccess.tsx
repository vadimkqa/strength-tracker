import { useEffect, useState } from 'react';
import { allowExactRestAlerts, restAlertsMayBeLate } from './native';

/** Only shown on Android phones that may deliver the rest alert late. */
export function RestAlertAccess() {
  const [late, setLate] = useState(false);
  useEffect(() => {
    let alive = true;
    restAlertsMayBeLate()
      .then((value) => alive && setLate(value))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  if (!late) return null;
  return (
    <>
      <p className="muted">
        Android may deliver rest alerts late while your phone is locked. Allow exact alarms for this
        app to get them on time.
      </p>
      <button
        className="full"
        onClick={() =>
          void allowExactRestAlerts()
            .then((granted) => setLate(!granted))
            .catch(() => {})
        }
      >
        Allow on-time alerts
      </button>
    </>
  );
}
