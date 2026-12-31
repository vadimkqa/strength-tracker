import { FileUp } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import type { Data } from './data';
import { addHistory, MAX_HISTORY_BYTES, readHistory, type ImportedHistory } from './history-import';
import type { Unit } from './settings';

const day = (start: string) =>
  new Date(start.slice(0, 10) + 'T12:00:00Z').toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** Bring sessions from another tracker. Nothing changes before the confirmation. */
export function HistoryImport({
  data,
  busy,
  onImport,
}: {
  data: Data;
  busy: boolean;
  onImport: (source: ImportedHistory, unit: Unit) => Promise<number>;
}) {
  const [source, setSource] = useState<ImportedHistory | null>(null),
    [unit, setUnit] = useState<Unit | null>(null),
    [status, setStatus] = useState(''),
    [error, setError] = useState(''),
    [working, setWorking] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const fail = (e: unknown) => setError((e as Error).message);
  async function read(file: File) {
    setWorking(true);
    setSource(null);
    setStatus('');
    setError('');
    try {
      if (file.size > MAX_HISTORY_BYTES) throw Error('Choose a file smaller than 20 MB.');
      const found = await readHistory(await file.text());
      setSource(found);
      setUnit(found.unit);
    } catch (e) {
      fail(e);
    } finally {
      setWorking(false);
    }
  }
  async function save() {
    if (!source || !unit) return;
    setWorking(true);
    setError('');
    try {
      const added = await onImport(source, unit);
      setSource(null);
      setStatus(
        added
          ? `Added ${count(added, 'workout')}. Find them in Progress.`
          : 'All of these workouts are already here. Nothing was changed.',
      );
    } catch (e) {
      fail(e);
    } finally {
      setWorking(false);
    }
  }
  const here = data.settings?.unit ?? 'kg';
  // The app re-renders every second; years of history are only checked when something changes.
  const { fresh, problem } = useMemo(() => {
    if (!source || !unit) return { fresh: 0, problem: '' };
    try {
      return { fresh: addHistory(data, source, unit).added, problem: '' };
    } catch (e) {
      return { fresh: 0, problem: (e as Error).message };
    }
  }, [data, source, unit]);
  return (
    <section className="card history-import" aria-labelledby="history-import-title">
      <h2 id="history-import-title">Switching from another app?</h2>
      <p className="muted">
        Export your workouts as a CSV file in Strong or Hevy, then choose the file here. Your
        records and last weights carry over.
      </p>
      <button
        className="full with-icon"
        disabled={busy || working}
        onClick={() => input.current?.click()}
      >
        <FileUp /> Choose workout file
      </button>
      <input
        ref={input}
        className="visually-hidden"
        tabIndex={-1}
        aria-label="Choose workout CSV file"
        type="file"
        accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain"
        disabled={busy || working}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void read(file);
          e.target.value = '';
        }}
      />
      {source && (
        <div className="history-import-review">
          <h3>
            {count(source.workouts.length, 'workout')}, {count(source.sets, 'set')}
          </h3>
          <p>
            {day(source.workouts[0].start)} to {day(source.workouts.at(-1)!.start)}
          </p>
          {source.unit === null && (
            <>
              <p id="history-unit">
                The file does not name its weight unit. Which one did you use?
              </p>
              <div className="segmented" role="group" aria-labelledby="history-unit">
                {(['kg', 'lb'] as Unit[]).map((u) => (
                  <button
                    key={u}
                    aria-pressed={unit === u}
                    className={unit === u ? 'chosen' : ''}
                    onClick={() => setUnit(u)}
                  >
                    {u === 'kg' ? 'Kilograms' : 'Pounds'}
                  </button>
                ))}
              </div>
            </>
          )}
          <ul className="muted">
            {unit && unit !== here && (
              <li>
                Weights are converted from {unit} to {here}.
              </li>
            )}
            {unit && !problem && fresh < source.workouts.length && (
              <li>
                {count(source.workouts.length - fresh, 'workout')} already here, not added again.
              </li>
            )}
            {source.warmups > 0 && <li>{count(source.warmups, 'warm-up set')} left out.</li>}
            {source.unsupported > 0 && (
              <li>{count(source.unsupported, 'set')} without reps left out, such as cardio.</li>
            )}
            <li>Your plan, streak and existing workouts stay as they are.</li>
          </ul>
          {problem && (
            <p role="alert" className="import-warning">
              {problem}
            </p>
          )}
          <button
            className="primary full"
            disabled={!unit || !!problem || !fresh || busy || working}
            onClick={() => void save()}
          >
            {unit && !problem && !fresh ? 'Nothing new to add' : 'Add to my history'}
          </button>
          <button className="full" disabled={working} onClick={() => setSource(null)}>
            Cancel
          </button>
        </div>
      )}
      {status && (
        <p role="status" className="import-success">
          {status}
        </p>
      )}
      {error && (
        <p role="alert" className="import-warning">
          {error}
        </p>
      )}
    </section>
  );
}
