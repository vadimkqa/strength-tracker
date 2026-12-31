import {
  ArrowRight,
  ChartNoAxesCombined,
  Check,
  ClipboardList,
  Dumbbell,
  Plus,
  Settings,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import { saveCorrection } from './corrections';
import {
  backupStatus,
  protectStorage,
  readLastBackup,
  restoreDeletedWorkout,
  writeLastBackup,
  type StorageProtection,
} from './data-protection';
import { equipmentName, exerciseIdentity } from './equipment';
import { preparePerformance } from './performance';
import { ProgressionProvider, ProgressionSettings } from './ProgressionViews';
import { RecordsDashboard } from './RecordsDashboard';
import { WorkoutCompletion } from './WorkoutCompletion';
import { saveWorkoutCompletion, savedWorkoutName } from './workout-completion';
import { workoutStatistics, loggedSet } from './workout-results';
import {
  calculateStreak,
  calendarWeek,
  levelFor,
  syncStreaks,
  STREAK_LEVELS,
  workoutStreakReason,
} from './streak';
import { initializeStreaks } from './streak-storage';
import { CalendarSettings } from './CalendarSettings';
import {
  applyAutomaticSelection,
  automaticSelectionKey,
  restRotationMessage,
  calendarStatus,
  carouselCompletions,
  matchesSuggestion,
  suggestWorkout,
} from './auto-selection';
import { StreakIcon, SecretStreakIcon } from './StreakIcon';
import { artworkFor, secretUnlocked } from './streak-artwork';
import { StreakDashboard } from './StreakDashboard';
import { SortableWorkout, SortableExercise } from './SortableWorkout';
import { syncExerciseCards } from './exercise-cards';
import { BackupPanel } from './BackupPanel';
import { BACKUP_FILENAME, restoreDatabaseBackup } from './backup';
import { ProgramEditor } from './ProgramEditor';
import { currentProgram } from './programs';
import type { TrainingProgram } from './importing/model';
import {
  carouselIndex,
  chooseWorkout,
  chooseWeek,
  workoutDifficulty,
  rotationWeeks,
  wrappedWeek,
} from './carousel-selection';
import { useKeyboardViewport } from './useKeyboardViewport';
import { WorkoutScreens } from './WorkoutScreens';
import {
  ensureController,
  reconcile,
  finalizeLogging,
  pendingLogs,
  restTarget,
} from './controller';
import { saveImportedPlan } from './plan-storage';
import { useEffect, useMemo, useRef, useState } from 'react';
import { usePageTransition } from './motion';
import { useBatches } from './batches';
import { applySettings, trainingZone, weightUnit, type Unit } from './settings';
import { SetupScreen } from './SetupScreen';
import { needsSetup, setUp } from './setup';
import { ReadyMadePlans } from './PlanPicker';
import { MuscleBalance } from './MuscleBalance';
import { BodyWeightCard } from './BodyWeightCard';
import { HistoryImport } from './HistoryImport';
import { saveHistoryImport, type ImportedHistory } from './history-import';
import { UnitSettings } from './UnitSettings';
import { RestAlertAccess } from './RestAlertAccess';
import { appReady, isNative, onBackButton, setRestAlert, shareFile } from './native';
import { WeeklyProgress } from './WeeklyProgress';
import { TrainingMonth } from './TrainingMonth';
import { searchHistory } from './history-search';
import { ExerciseDialog, knownExercises } from './ExerciseDialog';
import { createRoot } from 'react-dom/client';
import {
  loadData,
  saveData,
  createWorkout,
  newSet,
  formatTime,
  type Data,
  type Workout,
} from './data';
import { workouts, carouselWorkouts, templateLabel } from './workouts';
import { WorkoutCarousel, type CarouselHandle } from './WorkoutCarousel';
import { PlanImporter } from './PlanImporter';
import type { PlanDraft } from './plan-import';
import './style.css';

const label = templateLabel;
type Tab = 'Train' | 'Progress' | 'PRs' | 'Settings';
const tabIcons = { Train: Dumbbell, Progress: ChartNoAxesCombined, PRs: Trophy, Settings };
function prepareAddedExercise(w: Workout, name: string, data: Data) {
  const exercise = {
    id: crypto.randomUUID(),
    name,
    rest: data.restDefault,
    sets: [newSet(), newSet(), newSet()],
  };
  if (!data.equipment?.[exerciseIdentity(name)]) return exercise;
  return preparePerformance({ ...w, exercises: [exercise] }, data.history, data.equipment)
    .exercises[0];
}
function Page({
  view,
  order,
  ...props
}: React.ComponentProps<'main'> & { view: string; order: number }) {
  const main = useRef<HTMLElement>(null);
  usePageTransition(main, view, order);
  return (
    <div className="page-frame">
      <div className="page-scroll">
        <main ref={main} {...props} />
      </div>
    </div>
  );
}

function App() {
  useKeyboardViewport();
  const [data, setData] = useState<Data | null>(null),
    [tab, setTab] = useState<Tab>('Train'),
    [recordView, setRecordView] = useState<'weights' | 'streak'>('weights'),
    [savedData, setSavedData] = useState<Data | null>(null),
    [celebration, setCelebration] = useState<string | null>(null),
    [now, setNow] = useState(Date.now()),
    [error, setError] = useState(''),
    [fatal, setFatal] = useState(''),
    [pending, setPending] = useState(0),
    [restoring, setRestoring] = useState(false),
    [finishing, setFinishing] = useState(false),
    [summaryId, setSummaryId] = useState<string | null>(null),
    [lastBackup, setLastBackup] = useState(() => readLastBackup()),
    [protection, setProtection] = useState<StorageProtection>('unknown'),
    [deleted, setDeleted] = useState<Workout | null>(null),
    [query, setQuery] = useState(''),
    [adding, setAdding] = useState(false);
  const completionIntent = useRef<{ id: string; at: number } | null>(null);
  const committed = useRef<Data | null>(null),
    automaticKey = useRef<string | null>(null),
    toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const current = useRef<Data | null>(null),
    queue = useRef(Promise.resolve()),
    importing = useRef(false),
    carousel = useRef<CarouselHandle>(null);
  useEffect(() => {
    let alive = true;
    let release: (() => void) | undefined;
    const initialize = async () => {
      try {
        let d = await loadData();
        if (d.active) {
          const repaired = ensureController(d.active);
          if (JSON.stringify(repaired) !== JSON.stringify(d.active)) {
            d.active = repaired;
            await saveData(d);
          }
        }
        d = await initializeStreaks(d, Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC');
        if (alive) {
          committed.current = d;
          setSavedData(d);
          current.current = d;
          setData(d);
        }
      } catch (e) {
        if (alive) setFatal(String(e));
      }
    };
    // Only one tab edits this device's store at a time, preventing stale-tab overwrites.
    if (navigator.locks) {
      navigator.locks.request('strength-tracker-editor', { ifAvailable: true }, async (lock) => {
        if (!alive) return;
        if (!lock) {
          if (alive)
            setFatal(
              'Strength Trainer is already open in another tab. Close that tab, then reload here to protect your workout data.',
            );
          return;
        }
        await new Promise<void>((resolve) => {
          release = resolve;
          void initialize();
        });
      });
    } else void initialize();
    const timer = setInterval(() => setNow(Date.now()), 1000);
    const refreshCalendar = () => setNow(Date.now());
    document.addEventListener('visibilitychange', refreshCalendar);
    window.addEventListener('pageshow', refreshCalendar);
    if ('serviceWorker' in navigator && import.meta.env.PROD && !isNative) {
      navigator.serviceWorker
        .register(`${import.meta.env.BASE_URL}sw.js`)
        .catch((e) => setError('Offline support could not start: ' + e.message));
    }
    return () => {
      alive = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refreshCalendar);
      window.removeEventListener('pageshow', refreshCalendar);
      release?.();
    };
  }, []);
  useEffect(() => {
    const d = current.current;
    if (
      d?.streak &&
      !pending &&
      calendarWeek(now, d.streak.timeZone) > (d.streak.weeks.at(-1)?.week || '')
    )
      change((d) => d);
  }, [now, pending]);
  useEffect(() => () => clearTimeout(toastTimer.current), []);
  const loaded = !!data || !!fatal;
  useEffect(() => {
    if (loaded) appReady();
  }, [loaded]);
  // The alert belongs to the workout, not to a screen: it must survive switching tabs.
  const resting = data?.active ? restTarget(data.active) : null,
    restEnds = resting ? data!.active!.controller!.phaseStarted + resting * 1000 : null,
    restNext = data?.active?.exercises.find(
      (e) => e.id === data.active!.controller?.selected?.exerciseId,
    )?.name;
  useEffect(() => {
    if (loaded) setRestAlert(restEnds ? { at: restEnds, next: restNext } : null);
  }, [loaded, restEnds, restNext]);
  const goBack = useRef<() => boolean>(() => false);
  goBack.current = () => {
    if (!summaryId && tab === 'Train') return false;
    setSummaryId(null);
    setTab('Train');
    return true;
  };
  useEffect(() => onBackButton(() => goBack.current()), []);
  if (data) applySettings(data);
  // Years of sessions would stall the switch to Progress, so they mount as they are reached.
  const matches = data && tab === 'Progress' ? searchHistory(data, query) : [];
  const history = useBatches(matches.length, tab === 'Progress' && !summaryId);
  // Completion marks for the shown week and the two a swipe can wrap into.
  const weekCards = useMemo(() => {
    if (!data || data.active) return { completions: {}, neighbors: undefined };
    const at = Date.now(),
      history = savedData?.history || [];
    const of = (week: number) => ({
      week,
      completions: carouselCompletions({ ...data, rotationWeek: week }, at, history),
    });
    return {
      completions: carouselCompletions(data, at, history),
      neighbors:
        (data.trainingProgram || data.rotation) && rotationWeeks(data).length > 1
          ? { previous: of(wrappedWeek(data, -1)), next: of(wrappedWeek(data, 1)) }
          : undefined,
    };
  }, [data, savedData, Math.floor(now / 60_000)]);
  // Wait until there is something to protect: some browsers show a permission prompt.
  const hasWorkouts = !!savedData && (!!savedData.history.length || !!savedData.active);
  useEffect(() => {
    if (hasWorkouts) void protectStorage().then(setProtection);
  }, [hasWorkouts]);
  useEffect(() => {
    // Only committed completions may affect suggestions. Leave manual choices alone until an event changes this key.
    const saved = committed.current;
    if (!saved || saved.active || current.current?.active || pending || error || restoring) return;
    const key = automaticSelectionKey(saved, now);
    if (automaticKey.current === key) return;
    automaticKey.current = key;
    if (applyAutomaticSelection(saved, now) !== saved)
      change((d) => applyAutomaticSelection(d, now, saved.history));
  }, [now, savedData, pending, error, restoring]);
  function acceptSaved(d: Data, animate = true) {
    const previous = committed.current;
    committed.current = d;
    setSavedData(d);
    // A just-saved finish can be newer than the last 1s UI clock tick.
    // Refresh atomically with committed history so it is not briefly treated as future/incomplete.
    setNow(Date.now());
    // Awards come from finished history, never from the session being edited.
    if (!animate || !previous || d.active) return;
    const fresh = d.streak?.awards.filter(
      (a) => a.valid && !previous.streak?.awards.some((old) => old.id === a.id && old.valid),
    );
    const newest = STREAK_LEVELS.filter((l) => fresh?.some((a) => a.id === l.id)).at(-1);
    const secretJustUnlocked =
      secretUnlocked(calculateStreak(d).longest) &&
      !secretUnlocked(calculateStreak(previous).longest);
    if (newest || secretJustUnlocked) {
      setCelebration(secretJustUnlocked ? 'secret' : newest!.id);
      clearTimeout(toastTimer.current);
      toastTimer.current = setTimeout(() => setCelebration(null), 6000);
    }
  }
  function showStreak() {
    setSummaryId(null);
    setRecordView('streak');
    setTab('PRs');
    document.querySelector('.page-scroll')?.scrollTo({ top: 0, behavior: 'instant' });
  }
  /**
   * `keepHistory` edits touch only the running session or the card selection. History, streaks and
   * plans cannot change, so typing and swiping neither copy nor re-evaluate them.
   */
  function change(fn: (d: Data) => Data, animate = true, keepHistory = false) {
    if (!current.current || importing.current) return;
    try {
      completionIntent.current = null;
      const source = current.current;
      const next = keepHistory
        ? fn({ ...source, active: structuredClone(source.active) })
        : syncStreaks(fn(structuredClone(source)));
      current.current = next;
      setData(next);
      setPending((n) => n + 1);
      queue.current = queue.current
        .catch(() => {})
        .then(() => saveData(next))
        .then(() => {
          acceptSaved(next, animate);
          setError('');
        })
        .catch((e) =>
          setError(
            'Changes are not saved. Keep this tab open, export a backup, and retry saving. ' +
              String(e),
          ),
        )
        .finally(() => setPending((n) => n - 1));
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function commitCompletion() {
    const intent = completionIntent.current;
    if (!intent || !current.current || importing.current) return;
    // Synchronous lock prevents double taps, queued edits and backup/plan replacement
    // from changing the session while its final transaction is in flight.
    importing.current = true;
    setFinishing(true);
    setPending((n) => n + 1);
    try {
      await queue.current;
      const next = await saveWorkoutCompletion(current.current, intent.id, intent.at);
      current.current = next;
      setData(next);
      acceptSaved(next);
      completionIntent.current = null;
      setError('');
      setTab('Progress');
      setSummaryId(intent.id);
    } catch (e) {
      setError(
        'Changes are not saved. Your workout remains active. Retry saving to finish it. ' +
          String(e),
      );
    } finally {
      importing.current = false;
      setFinishing(false);
      setPending((n) => n - 1);
    }
  }
  function requestCompletion() {
    if (importing.current || !current.current?.active) return;
    if (!confirm('Finish and save this workout?')) return;
    completionIntent.current = { id: current.current.active.id, at: Date.now() };
    void commitCompletion();
  }
  function activeChange(fn: (w: Workout) => Workout) {
    const edit = (d: Data) => ({
      ...d,
      active: d.active
        ? (() => {
            const w = ensureController(fn(ensureController(d.active)));
            finalizeLogging(w);
            reconcile(w);
            const focused = document.activeElement;
            const editing = focused?.matches('input,textarea,select')
              ? focused.closest<HTMLElement>('[data-exercise-id]')?.dataset.exerciseId
              : undefined;
            return syncExerciseCards(d.active, w, editing);
          })()
        : null,
    });
    change(edit, true, true);
  }
  function exportData() {
    if (!current.current) return;
    const text = JSON.stringify(current.current, null, 2);
    if (isNative) {
      void shareFile(new File([text], BACKUP_FILENAME)).catch((e) => setError(String(e)));
      return;
    }
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = BACKUP_FILENAME;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
  }
  async function importData(source: unknown) {
    if (!current.current || importing.current) throw Error('Wait for the current save to finish.');
    importing.current = true;
    setRestoring(true);
    try {
      await queue.current;
      const next = await restoreDatabaseBackup(current.current!, source, true);
      current.current = next;
      setData(next);
      acceptSaved(next, false);
      setError('');
    } finally {
      importing.current = false;
      setRestoring(false);
    }
  }
  async function importHistory(source: ImportedHistory, unit: Unit) {
    if (!current.current || importing.current) throw Error('Wait for the current save to finish.');
    importing.current = true;
    setRestoring(true);
    try {
      await queue.current;
      const result = await saveHistoryImport(current.current, source, unit);
      current.current = result.data;
      setData(result.data);
      acceptSaved(result.data, false);
      setError('');
      return result.added;
    } finally {
      importing.current = false;
      setRestoring(false);
    }
  }
  async function applyPlan(draft: PlanDraft | TrainingProgram) {
    if (!current.current || importing.current) throw Error('Wait for the current save to finish.');
    importing.current = true;
    setRestoring(true);
    try {
      await queue.current;
      const next = await saveImportedPlan(current.current, draft, true);
      current.current = next;
      setData(next);
      acceptSaved(next, false);
      setError('');
    } finally {
      importing.current = false;
      setRestoring(false);
    }
  }
  // Timers re-render the app every second. History-wide summaries only change with saved data
  // or the calendar, so recompute them when either does (every midnight is also a new minute).
  const minute = Math.floor(now / 60_000);
  const summaries = useMemo(
    () =>
      // Only the home screen shows these.
      savedData && !savedData.active
        ? {
            suggestion: suggestWorkout(savedData, now),
            restMessage: restRotationMessage(savedData, now),
            streakReport: calculateStreak(savedData, now),
          }
        : null,
    [savedData, minute],
  );
  if (fatal)
    return (
      <main>
        <h1>Your data comes first.</h1>
        <p role="alert">{fatal}</p>
        <p>
          No stored data has been replaced. Export the original localStorage data from your previous
          app or resolve storage access before continuing.
        </p>
        <button onClick={() => location.reload()}>Try again</button>
      </main>
    );
  if (!data)
    return (
      <main>
        <h1>Strength Trainer</h1>
        <p>Opening your training journal…</p>
      </main>
    );
  if (needsSetup(data))
    return (
      <Page view="setup" order={0} inert={restoring}>
        <SetupScreen
          restore={importData}
          start={(choice) => {
            change((d) => setUp(d, choice), false);
            if (!choice.plan) setTab('Settings');
            document.querySelector('.page-scroll')?.scrollTo({ top: 0, behavior: 'instant' });
          }}
        />
        {error && (
          <p role="alert" className="notice">
            {error}
          </p>
        )}
      </Page>
    );
  const active = data.active;

  const summary =
    summaryId && savedData?.history.some((w) => w.id === summaryId) ? summaryId : null;
  const cards = carouselWorkouts(
    data.rotation,
    data.rotationWeek,
    data.trainingProgram,
    data.week,
    currentProgram(data)?.calendar?.days,
  );
  const index = carouselIndex(data);
  const programTemplate = data.trainingProgram?.workouts.find(
    (w) => w.id === cards[index]?.templateKey,
  );
  const rotationSession = programTemplate
    ? {
        key: programTemplate.id,
        day: programTemplate.day || 'Unscheduled',
        intensity: programTemplate.intensity,
        week: programTemplate.week,
      }
    : data.rotation?.sessions.find(
        (s) => s.week === (data.rotationWeek || 1) && s.workout === cards[index]?.key,
      );
  const selectedIntensity = workoutDifficulty(data, index);
  const suggestion = summaries?.suggestion ?? null;
  const restMessage = summaries?.restMessage ?? null;
  const calendarMessage = calendarStatus(data, now);
  const { completions, neighbors } = weekCards;
  const selectedCompletion = completions[cards[index]?.key];
  const context = selectedCompletion?.completed
    ? 'Completed'
    : matchesSuggestion(data, suggestion)
      ? suggestion?.kind
      : null;
  const backup = backupStatus(data.history, lastBackup, now);
  const streakReport = summaries?.streakReport ?? null;
  const streakLevel = levelFor(streakReport?.current || 0);
  const celebrating = STREAK_LEVELS.find((l) => l.id === celebration);
  const celebratingSecret = celebration === 'secret' && secretUnlocked(streakReport?.longest || 0);
  return (
    <>
      <Page
        view={
          summary
            ? 'summary'
            : tab === 'PRs'
              ? `PRs-${recordView}`
              : tab === 'Train' && active
                ? 'workout'
                : tab
        }
        order={
          ['Train', 'Progress', 'PRs', 'Settings'].indexOf(tab) +
          (tab === 'PRs' && recordView === 'streak' ? 0.5 : 0)
        }
        inert={restoring || finishing}
        className={
          summary
            ? 'completion-screen'
            : tab === 'Train'
              ? active
                ? 'active-workout'
                : 'home-screen'
              : undefined
        }
      >
        <header
          className={!summary && tab === 'Train' && !active ? 'streak-home-header' : undefined}
        >
          <div className="brand">
            <img
              className="brand-mark"
              src={`${import.meta.env.BASE_URL}icon-st-v2-192.png`}
              alt="Strength Trainer sT dumbbell logo"
              width="44"
              height="44"
            />
            <span className="brand-owner">VADIMKQA</span>
            <span className="brand-divider" aria-hidden="true" />
            <span className="brand-wordmark">
              <span>STRENGTH</span>
              <b>TRAINER</b>
            </span>
          </div>
          <span className="edition">
            2.0 <span>●</span>
          </span>
          {!summary && tab === 'Train' && !active && (
            <button
              className="streak-indicator"
              aria-label={`Strength Streak, ${streakReport?.current || 0} consecutive ${streakReport?.current === 1 ? 'week' : 'weeks'}`}
              onClick={showStreak}
            >
              <span className="streak-badge-art">
                <StreakIcon level={streakLevel} />
              </span>
              <strong>
                {streakReport?.current || 0}
                <small>w</small>
              </strong>
            </button>
          )}
        </header>
        {error && (
          <aside role="alert" className="notice">
            {error}
            <button
              onClick={() =>
                completionIntent.current ? void commitCompletion() : change((d) => d)
              }
            >
              Retry saving
            </button>
            <button onClick={exportData}>Export backup</button>
          </aside>
        )}
        {summary && savedData && (
          <WorkoutCompletion
            data={savedData}
            id={summary}
            save={async (source, draft) => {
              if (importing.current || !current.current) throw Error('A save is already running.');
              importing.current = true;
              try {
                await queue.current;
                const next = await saveCorrection(current.current, source, draft);
                automaticKey.current = automaticSelectionKey(next, Date.now());
                current.current = next;
                setData(next);
                acceptSaved(next, false);
                setError('');
              } finally {
                importing.current = false;
              }
            }}
            done={() => {
              setSummaryId(null);
              setCelebration(null);
              setTab('Train');
            }}
          />
        )}
        {!summary && tab === 'Train' && (
          <>
            {!active ? (
              cards.length ? (
                <>
                  <h1 className="visually-hidden">
                    Train · {currentProgram(data)?.name || 'Strength Tracker'}
                  </h1>
                  {(data.rotation?.weeks || data.trainingProgram?.rotation?.weeks || []).length >
                    1 && (
                    <div className="rotation-selection">
                      <div
                        id="rotation-week"
                        className="segmented week-segments"
                        role="group"
                        aria-label="TRAINING ROTATION"
                        data-week={data.rotationWeek || 1}
                      >
                        {(data.rotation?.weeks || data.trainingProgram?.rotation?.weeks || []).map(
                          (w) => (
                            <button
                              key={w}
                              type="button"
                              aria-pressed={(data.rotationWeek || 1) === w}
                              className={(data.rotationWeek || 1) === w ? 'chosen' : ''}
                              onClick={() => {
                                if ((data.rotationWeek || 1) !== w) change((d) => chooseWeek(d, w));
                              }}
                            >
                              Week {w}
                            </button>
                          ),
                        )}
                      </div>
                    </div>
                  )}
                  {(restMessage || context || calendarMessage) && (
                    <div className="train-statuses">
                      {restMessage && (
                        <p className="rest-rotation-context" role="status">
                          {restMessage}
                        </p>
                      )}
                      {(context || (!restMessage && calendarMessage)) && (
                        <p
                          className="calendar-context"
                          role="status"
                          title={calendarMessage || undefined}
                        >
                          {context ||
                            (currentProgram(data)?.calendar?.enabled === false
                              ? 'Calendar selection off'
                              : 'Calendar selection needs setup in Settings')}
                        </p>
                      )}
                    </div>
                  )}
                  <WorkoutCarousel
                    completions={completions}
                    neighbors={neighbors}
                    dayOverrides={currentProgram(data)?.calendar?.days}
                    ref={carousel}
                    selected={index}
                    // Within a week only the selection changes. Crossing weeks can change the
                    // streak's cycle, so that takes the full path.
                    onSelect={(i, wrap = 0) =>
                      change((d) => chooseWorkout(d, i, wrap), !!wrap, !wrap)
                    }
                    plan={data.plan}
                    week={selectedIntensity}
                    program={data.trainingProgram}
                    preferredIntensity={data.week}
                    rotation={data.rotation}
                    rotationWeek={data.rotationWeek || 1}
                  >
                    <div className="intensity">
                      <span className="eyebrow">TRAINING INTENSITY</span>
                      <div className="segmented" role="group" aria-label="Training intensity">
                        {['easy', 'heavy'].map((w) => (
                          <button
                            key={w}
                            aria-pressed={selectedIntensity === w}
                            className={selectedIntensity === w ? 'chosen' : ''}
                            onClick={() =>
                              change((d) =>
                                ['legacy-txt', 'built-in'].includes(
                                  d.trainingProgram?.source.format || '',
                                )
                                  ? { ...d, week: w, difficultyOverride: undefined }
                                  : rotationSession
                                    ? {
                                        ...d,
                                        difficultyOverride: { key: rotationSession.key, value: w },
                                      }
                                    : { ...d, week: w },
                              )
                            }
                          >
                            {w === 'heavy' ? 'HARD' : 'EASY'}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="pagination" aria-label="Choose workout">
                      {cards.map((c, i) => (
                        <button
                          key={c.key}
                          aria-label={`Select ${c.name}`}
                          aria-current={index === i ? 'true' : undefined}
                          className={index === i ? 'selected' : ''}
                          onClick={() => carousel.current?.select(i)}
                        />
                      ))}
                    </div>
                  </WorkoutCarousel>
                  {currentProgram(data)?.review && (
                    <p className="notice">
                      Review this program's ownership in Settings before starting it.
                    </p>
                  )}
                  <button
                    className="primary start"
                    disabled={
                      !!currentProgram(data)?.review ||
                      ((!!data.rotation || !!programTemplate) &&
                        (!rotationSession || !data.plan[rotationSession.key]))
                    }
                    onClick={() => {
                      if (
                        selectedCompletion?.completed &&
                        !confirm(
                          'This scheduled workout is already completed. Start a separate repeat workout? Your saved session will stay unchanged.',
                        )
                      )
                        return;
                      // Only adds the session, so saved history is neither copied nor re-evaluated.
                      const start = (d: Data) => ({
                        ...d,
                        active: {
                          ...(rotationSession
                            ? createWorkout(
                                rotationSession.key,
                                selectedIntensity,
                                d.plan,
                                Date.now(),
                                d.history,
                                programTemplate && !programTemplate.legacyKey
                                  ? {
                                      displayName: programTemplate.name,
                                      cycleWeek: programTemplate.week,
                                    }
                                  : undefined,
                                d.equipment,
                              )
                            : createWorkout(
                                cards[index]?.key,
                                d.week,
                                d.plan,
                                Date.now(),
                                d.history,
                                undefined,
                                d.equipment,
                              )),
                          programId: d.activeProgramId,
                          ...(selectedCompletion ? { scheduledFor: selectedCompletion.date } : {}),
                        },
                      });
                      change(start, true, true);
                      // A short home screen may be scrolled past the new timer's header slot.
                      document
                        .querySelector('.page-scroll')
                        ?.scrollTo({ top: 0, behavior: 'instant' });
                    }}
                  >
                    START WORKOUT{' '}
                    <span>
                      <ArrowRight />
                    </span>
                  </button>
                </>
              ) : (
                <section className="card">
                  <h2>{currentProgram(data)?.name}</h2>
                  <p>This program has no workout sessions. Review its program notes in Settings.</p>
                  <button onClick={() => setTab('Settings')}>Open program editor</button>
                </section>
              )
            ) : (
              <>
                <div className="section-title">
                  <div>
                    <p className="eyebrow">
                      {active.week
                        ? active.week === 'heavy'
                          ? 'HARD'
                          : active.week.toUpperCase()
                        : 'INTENSITY UNSPECIFIED'}{' '}
                      · IN SESSION
                    </p>
                    <h1>
                      {active.displayName ||
                        data.trainingProgram?.workouts.find(
                          (w) => w.id === active.name && !w.legacyKey,
                        )?.name ||
                        label(active.name)}
                    </h1>
                  </div>
                  <div className="active-workout-tools">
                    {' '}
                    <button
                      className="with-icon"
                      aria-label="Add exercise"
                      onClick={() => setAdding(true)}
                    >
                      <Plus /> Add
                    </button>
                    {adding && (
                      <ExerciseDialog
                        title="Add exercise"
                        action="Add"
                        library
                        taken={active.exercises.map((e) => e.name)}
                        names={knownExercises(data).filter(
                          (n) => !active.exercises.some((e) => e.name === n),
                        )}
                        submit={(name) =>
                          activeChange((w) => ({
                            ...w,
                            exercises: [...w.exercises, prepareAddedExercise(w, name, data)],
                          }))
                        }
                        close={() => setAdding(false)}
                      />
                    )}
                  </div>
                </div>
                <p className="workout-duration muted">
                  Workout duration: {formatTime((now - active.started) / 1000)}
                </p>
                <ProgressionProvider data={data} change={change}>
                  <SortableWorkout
                    key={active.id}
                    workout={active}
                    change={(fn) =>
                      change((d) => ({ ...d, active: d.active ? fn(d.active) : null }))
                    }
                  >
                    <WorkoutScreens
                      workout={active}
                      now={now}
                      change={activeChange}
                      finish={requestCompletion}
                    >
                      <h2 className="visually-hidden">Exercises</h2>
                      {active.exercises.map((ex) => (
                        <SortableExercise
                          key={ex.id}
                          exercise={ex}
                          workout={active}
                          change={activeChange}
                        />
                      ))}
                      <details className="workout-streak-options">
                        <summary>Streak eligibility</summary>
                        <label className="checkbox-label">
                          <input
                            type="checkbox"
                            checked={!!active.streakExcluded}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              activeChange((w) => ({ ...w, streakExcluded: checked }));
                            }}
                          />
                          Practice/test workout (exclude from Strength Streak)
                        </label>
                        <p className="muted">
                          This session will still be saved, without streak credit.
                        </p>
                      </details>
                      <button
                        className="primary full with-icon"
                        disabled={
                          active.controller?.phase === 'set' || pendingLogs(active).length > 0
                        }
                        onClick={requestCompletion}
                      >
                        <Check /> Finish & save workout
                      </button>
                      <button
                        className="danger full with-icon"
                        onClick={() => {
                          if (confirm('Discard this active workout? Saved history will be kept.'))
                            change((d) => ({ ...d, active: null }));
                        }}
                      >
                        <Trash2 /> Discard workout
                      </button>
                    </WorkoutScreens>
                  </SortableWorkout>
                </ProgressionProvider>
              </>
            )}
          </>
        )}
        {!summary && tab === 'Progress' && (
          <>
            <div className="page-title">
              <p className="eyebrow">THE WORK ADDS UP</p>
              <h1>Your progress.</h1>
              <p>Every session is a step forward.</p>
            </div>
            {backup.due && (
              <aside className="backup-reminder" aria-label="Backup reminder">
                <p>
                  <strong>Time for a backup.</strong> {backup.unsaved} new or edited{' '}
                  {backup.unsaved === 1 ? 'workout has' : 'workouts have'} no recorded backup.
                </p>
                <button
                  onClick={() => {
                    document.querySelector('.page-scroll')?.scrollTo(0, 0);
                    setTab('Settings');
                  }}
                >
                  Back up now
                </button>
              </aside>
            )}
            {data.history.length > 0 && <WeeklyProgress history={data.history} now={now} />}
            <div className="stats">
              <section className="card">
                <strong>{data.history.length}</strong>
                <span>WORKOUTS</span>
              </section>
              <section className="card">
                <strong>
                  {data.history.reduce(
                    (n, w) =>
                      n +
                      w.exercises.reduce(
                        (n, e) => n + e.sets.filter((s) => loggedSet(e, s)).length,
                        0,
                      ),
                    0,
                  )}
                </strong>
                <span>SETS COMPLETED</span>
              </section>
            </div>
            {data.history.length > 0 && <MuscleBalance history={data.history} now={now} />}
            {data.history.length > 0 && <TrainingMonth data={data} now={now} />}
            <BodyWeightCard data={data} change={change} now={now} />
            <div className="section-title">
              <h2>Workout history</h2>
              <span>ALL TIME</span>
            </div>
            {data.history.length > 0 && (
              <input
                type="search"
                className="history-search"
                aria-label="Search history"
                placeholder="Search by exercise or workout"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            )}
            {data.history.length > 0 && !matches.length && (
              <p className="muted" role="status">
                No sessions match “{query.trim()}”.
              </p>
            )}
            {!data.history.length ? (
              <section className="card empty">
                <ChartNoAxesCombined />
                <h3>Your story starts here.</h3>
                <p>Finish your first workout to see it here.</p>
                <button className="with-icon" onClick={() => setTab('Train')}>
                  Go to Train <ArrowRight />
                </button>
              </section>
            ) : (
              matches.slice(0, history.shown).map((w, i) => (
                <section className="card" key={w.id + ':' + i}>
                  <p className="eyebrow">
                    {new Date(w.finished ?? w.started).toLocaleDateString(undefined, {
                      timeZone: trainingZone(),
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })}{' '}
                    ·{' '}
                    {w.week
                      ? w.week === 'heavy'
                        ? 'HARD'
                        : w.week.toUpperCase()
                      : 'INTENSITY UNSPECIFIED'}
                  </p>
                  <h3>{savedWorkoutName(data, w)}</h3>
                  <p className="muted">
                    {workoutStatistics(w).sets} sets ·{' '}
                    {w.finished
                      ? formatTime((w.finished - w.started) / 1000)
                      : 'Imported unfinished session'}
                  </p>
                  {Number.isFinite(w.finished) &&
                    savedData?.history.some((item) => item.id === w.id) && (
                      <button
                        className="history-summary-button with-icon"
                        onClick={() => {
                          setSummaryId(w.id);
                          setCelebration(null);
                        }}
                      >
                        <ClipboardList /> View workout summary
                      </button>
                    )}
                  <details>
                    <summary>View sets</summary>
                    {w.exercises.map((e, j) => (
                      <div className="history-ex" key={j}>
                        <b>{e.name}</b>
                        <p className="muted">
                          {e.sets
                            .filter((s) => loggedSet(e, s))
                            .map((s) =>
                              [
                                equipmentName(data, e, s),
                                `${s.weight || 0} ${weightUnit()} × ${s.reps}`,
                              ]
                                .filter(Boolean)
                                .join(' · '),
                            )
                            .join(' · ') || 'No completed sets'}
                        </p>
                      </div>
                    ))}
                  </details>
                  <details className="session-options">
                    <summary>Session options</summary>
                    <p className="streak-eligibility muted">
                      {workoutStreakReason(w, now)
                        ? `Streak: ${workoutStreakReason(w, now)}`
                        : `Saved completed session · counts once per ${trainingZone()} date, regardless of exercises or template.`}
                    </p>
                    {!query.trim() && (
                      <>
                        <label className="checkbox-label history-streak-exclusion">
                          <input
                            type="checkbox"
                            checked={!!w.streakExcluded}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              change((d) => ({
                                ...d,
                                history: d.history.map((item) =>
                                  item.id === w.id ? { ...item, streakExcluded: checked } : item,
                                ),
                              }));
                            }}
                          />
                          Exclude from Strength Streak (test or practice)
                        </label>
                        <button
                          className="danger with-icon"
                          onClick={() => {
                            if (
                              confirm(
                                'Delete this saved workout? You can undo this until you close the app.',
                              )
                            ) {
                              change((d) => ({
                                ...d,
                                history: d.history.filter((_, j) => j !== i),
                              }));
                              setCelebration(null);
                              setDeleted(w);
                            }
                          }}
                        >
                          <Trash2 /> Delete session
                        </button>
                      </>
                    )}
                  </details>
                </section>
              ))
            )}
            {history.shown < matches.length && (
              <button ref={history.sentinel} className="full" onClick={history.more}>
                Show older workouts
              </button>
            )}
            {deleted && (
              <aside className="undo-delete" role="status">
                <span>Deleted {savedWorkoutName(data, deleted)}</span>
                <button
                  onClick={() => {
                    // Returning streak credit is not a new achievement, so do not celebrate it.
                    change((d) => restoreDeletedWorkout(d, deleted), false);
                    setDeleted(null);
                  }}
                >
                  Undo
                </button>
                <button aria-label="Dismiss undo" onClick={() => setDeleted(null)}>
                  <X />
                </button>
              </aside>
            )}
          </>
        )}
        {!summary && tab === 'PRs' && (
          <>
            <div className="segmented record-tabs" role="tablist" aria-label="Record views">
              <button
                role="tab"
                id="prs-weights-tab"
                aria-controls="prs-weights-panel"
                aria-selected={recordView === 'weights'}
                className={recordView === 'weights' ? 'chosen' : ''}
                onClick={() => setRecordView('weights')}
              >
                Weight PRs
              </button>
              <button
                role="tab"
                id="prs-streak-tab"
                aria-controls="prs-streak-panel"
                aria-selected={recordView === 'streak'}
                className={recordView === 'streak' ? 'chosen' : ''}
                onClick={() => setRecordView('streak')}
              >
                Strength Streak
              </button>
            </div>
            {recordView === 'streak' && savedData?.streak ? (
              <StreakDashboard
                data={savedData}
                now={now}
                busy={!!pending || restoring}
                change={change}
              />
            ) : (
              <div role="tabpanel" id="prs-weights-panel" aria-labelledby="prs-weights-tab">
                <RecordsDashboard
                  data={data}
                  change={change}
                  now={now}
                  busy={!!pending || restoring}
                />
              </div>
            )}
          </>
        )}
        {!summary && tab === 'Settings' && (
          <>
            <div className="page-title">
              <p className="eyebrow">MAKE IT YOURS</p>
              <h1>Settings.</h1>
              <p>A plan that moves with you.</p>
            </div>
            <BackupPanel
              data={data}
              ready={!pending && !restoring}
              onRestore={importData}
              lastBackup={lastBackup}
              unsaved={backup.unsaved}
              protection={protection}
              onSaved={(at) => {
                writeLastBackup(at);
                setLastBackup(at);
              }}
            />
            <HistoryImport data={data} busy={!!pending || restoring} onImport={importHistory} />
            <ReadyMadePlans onApply={applyPlan} />
            <PlanImporter onApply={applyPlan} />
            <ProgramEditor data={data} change={change} />
            <UnitSettings data={data} change={change} />
            <CalendarSettings data={data} change={change} />
            <ProgressionSettings data={data} change={change} />
            <section className="card">
              <h2>Rest preferences</h2>
              <label htmlFor="default-rest">DEFAULT REST FOR NEW EXERCISES</label>
              <select
                id="default-rest"
                value={data.restDefault}
                onChange={(e) => change((d) => ({ ...d, restDefault: Number(e.target.value) }))}
              >
                {[...new Set([60, 90, 120, 180, 240, data.restDefault])]
                  .sort((a, b) => a - b)
                  .map((t) => (
                    <option key={t} value={t}>
                      {t} seconds
                    </option>
                  ))}
              </select>
              <RestAlertAccess />
            </section>
            <p className="footnote">
              Weights in {weightUnit()}. Training days follow {trainingZone()} time.
            </p>
            <p className="footnote">
              <a
                href="https://vadimkqa.github.io/strength-tracker/privacy.html"
                target="_blank"
                rel="noreferrer"
              >
                Privacy and support
              </a>
            </p>
            <p className="footnote">STRENGTH TRAINER 2.0 · LOCAL FIRST</p>
          </>
        )}
        {(celebrating || celebratingSecret) && !active && !summary && (
          <aside className="streak-celebration" role="status">
            {celebratingSecret ? (
              <SecretStreakIcon longest={streakReport!.longest} />
            ) : (
              <StreakIcon level={celebrating!} />
            )}
            <div>
              <small>ACHIEVEMENT UNLOCKED</small>
              <strong>
                {celebratingSecret ? 'Secret achievement unlocked' : artworkFor(celebrating!).name}
              </strong>
            </div>
            <button
              aria-label="View unlocked streak achievement"
              onClick={() => {
                setCelebration(null);
                showStreak();
              }}
            >
              View
            </button>
          </aside>
        )}
        <p className="save-status" aria-live="polite">
          {finishing
            ? 'Saving workout…'
            : pending
              ? 'Saving…'
              : error
                ? 'Check saving status above'
                : 'Saved on this device'}
        </p>
      </Page>
      {finishing && (
        <div className="completion-saving" role="status">
          Saving your workout…
        </div>
      )}
      {restoring && (
        <div className="restore-overlay" role="status">
          Merging your backup safely…
        </div>
      )}
      <nav aria-label="Main navigation">
        {(['Train', 'Progress', 'PRs', 'Settings'] as Tab[]).map((t) => {
          const TabIcon = tabIcons[t];
          return (
            <button
              key={t}
              className={tab === t ? 'active' : ''}
              aria-current={tab === t ? 'page' : undefined}
              disabled={finishing}
              onClick={() => {
                setSummaryId(null);
                document.querySelector('.page-scroll')?.scrollTo(0, 0);
                setTab(t);
              }}
            >
              <TabIcon />
              <span>{t}</span>
              {t === 'Settings' && backup.due && <i className="backup-dot" aria-hidden="true" />}
            </button>
          );
        })}
      </nav>
    </>
  );
}
createRoot(document.getElementById('root')!).render(<App />);
