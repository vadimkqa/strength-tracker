import 'fake-indexeddb/auto';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { createDatabaseBackup, restoreDatabaseBackup } from './backup';
import { emptyData } from './data';
import { calculateStreak, syncStreaks } from './streak';
import { TrainingWeekCalendar } from './TrainingWeekCalendar';
import { fillWeek, streakFixture } from '../tests/streak-unit-fixture';

it('renders confirmed ranges after backup restore, without treating cancelled or adjacent dates as freeze days', async () => {
  const data = streakFixture(3);
  fillWeek(data, '2026-03-16');
  const at = Date.parse('2026-03-29T22:00:00Z');
  const original = syncStreaks(data, at);
  original.streak!.freezes = [
    { id: 'recorded', start: '2026-03-24', end: '2026-03-29', updatedAt: at - 1 },
    { id: 'cancelled', start: '2026-03-23', end: '2026-03-23', updatedAt: at - 1, cancelled: true },
  ];
  const backup = await createDatabaseBackup(original, 'freeze-calendar-source');
  const restored = await restoreDatabaseBackup(emptyData(), backup, true, 'freeze-calendar-dest');
  expect(restored.streak!.freezes).toEqual(original.streak!.freezes);
  const report = calculateStreak(restored, at);
  const prior = report.weeks.find((week) => week.week === '2026-03-23')!;
  expect(prior.status).toBe('failed'); // Monday was missed outside the confirmed period.
  const markup = renderToStaticMarkup(
    <TrainingWeekCalendar days={prior.chosen!.days} restPeriods={restored.streak!.freezes!} />,
  );
  expect(markup).toContain('Monday 2026-03-23: Missed planned day');
  expect(markup).toContain('Tuesday 2026-03-24: Freeze');
  expect(markup).toContain('Sunday 2026-03-29: Freeze');
  expect(report.currentWeek?.chosen?.days[0]).toMatchObject({ date: '2026-03-30', today: true });
  expect(report.current).toBe(0);
  expect(report.longest).toBe(1);
});
