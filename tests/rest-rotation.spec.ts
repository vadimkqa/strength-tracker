import { expect, test, type Page } from '@playwright/test';
import { applyAutomaticSelection } from '../src/auto-selection';
import { updateFreezes } from '../src/streak-freeze';
import { calendarFixture, noon, savedSession } from './calendar-fixture';
import { stored } from './exercise-fixture';
import type { Data } from '../src/data';

function fixture() {
  const data = applyAutomaticSelection(calendarFixture(), noon('2026-11-21'));
  data.streak!.freezes = updateFreezes(
    [],
    {
      type: 'save',
      range: { start: '2026-11-23', end: '2026-11-29' },
    },
    noon('2026-11-22'),
  );
  data.history = [savedSession(data, 2, 'Saturday', '2026-11-21')];
  return data;
}
async function seed(page: Page, data: Data, date: string) {
  await page.clock.setSystemTime(Date.parse(date));
  await page.addInitScript((seed) => {
    if (!localStorage.getItem('strength-tracker-v1'))
      localStorage.setItem('strength-tracker-v1', JSON.stringify(seed));
  }, data);
  await page.goto('/strength-tracker/');
}
const week = (page: Page) => page.getByLabel('TRAINING ROTATION', { exact: true });
const card = (page: Page) => page.locator('.stack-front');

test('freezes the automatic selection until Vienna midnight, then restarts from the first scheduled workout', async ({
  page,
}) => {
  const data = fixture();
  await seed(page, data, '2026-11-29T22:58:00Z');
  await expect(week(page)).toHaveAttribute('data-week', '2');
  await expect(card(page)).toHaveAttribute('aria-label', 'Hammer Press Day');
  await expect(
    page.getByText('Rest period active · Automatic rotation paused', { exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Select Leg Day', exact: true }).click();
  await expect(card(page)).toHaveAttribute('aria-label', 'Leg Day');
  await stored(page);
  await page.reload();
  await expect(card(page)).toHaveAttribute('aria-label', 'Leg Day');
  await page.clock.setSystemTime(Date.parse('2026-11-29T23:00:00Z'));
  await expect(page.getByText('Rest complete · Starting Week 1', { exact: true })).toBeVisible();
  await expect(week(page)).toHaveAttribute('data-week', '1');
  await expect(card(page)).toHaveAttribute('aria-label', 'Bench Day');
  await expect(page.getByText('NEXT WORKOUT', { exact: true })).toBeVisible();
  await stored(page);
  await page.reload();
  await expect(card(page)).toHaveAttribute('aria-label', 'Bench Day');
  expect((await stored(page)).history).toEqual(data.history);
  await page.getByRole('button', { name: 'Week 2', exact: true }).click();
  await expect(week(page)).toHaveAttribute('data-week', '2');
  await page.getByRole('button', { name: 'Select Hammer Press Day', exact: true }).click();
  await expect(card(page)).toHaveAttribute('aria-label', 'Hammer Press Day');
  await page.clock.setSystemTime(noon('2026-12-08'));
  await expect(card(page)).toHaveAttribute('aria-label', 'Bench Day');
  await expect(week(page)).toHaveAttribute('data-week', '2');
  await expect(page.getByText("TODAY'S WORKOUT", { exact: true })).toBeVisible();
  const latest = await stored(page);
  expect(latest.active).toBeNull();
  expect(latest.history).toEqual(data.history);
  expect(latest.streak.awards).toEqual(data.streak!.awards);
});

test('leaves an active session intact across rest end and applies the restart after it closes', async ({
  page,
}) => {
  const data = fixture();
  await seed(page, data, '2026-11-29T22:54:00Z');
  await page.getByRole('button', { name: /^START WORKOUT/ }).click();
  const before = await stored(page);
  expect(before.active).toBeTruthy();
  const template = data.trainingProgram!.workouts.find(
    (w) => w.week === 2 && w.name === 'Hammer Press Day',
  );
  expect(before.active.name).toBe(template!.id);
  await page.clock.setSystemTime(Date.parse('2026-11-29T23:01:00Z'));
  await page.reload();
  await expect(
    page.getByRole('heading', { name: 'Week 2 · Saturday · Hammer Press Day · Easy', exact: true }),
  ).toBeVisible();
  expect((await stored(page)).active).toEqual(before.active);
  page.once('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'Discard workout', exact: true }).click();
  await expect(card(page)).toHaveAttribute('aria-label', 'Bench Day');
  await expect(week(page)).toHaveAttribute('data-week', '1');
  expect((await stored(page)).history).toEqual(data.history);
});
