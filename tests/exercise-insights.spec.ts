import { test, expect } from '@playwright/test';
import { createWorkout, emptyData } from '../src/data';

test('an exercise shows its best and recent sessions, and a record set is marked when logged', async ({
  page,
}) => {
  const d = emptyData();
  d.history = [2, 9].map((ago) => {
    const finished = Date.now() - ago * 86_400_000;
    const w = createWorkout('Tuesday · Bench focus', 'heavy', d.plan, finished - 3_600_000);
    Object.assign(w.exercises[0].sets[0], { weight: String(102 - ago), reps: '5', done: true });
    return { ...w, finished };
  });
  await page.addInitScript((d) => {
    if (!localStorage.getItem('strength-tracker-v1'))
      localStorage.setItem('strength-tracker-v1', JSON.stringify(d));
  }, d);
  await page.goto('/strength-tracker/');
  await page.getByRole('button', { name: /^START WORKOUT/ }).click();
  const card = page.locator('.exercise-card').first();
  const summary = card.getByText('Best 100 kg × 5', { exact: true });
  await summary.click();
  await expect(
    card.getByRole('list', { name: /Recent sessions/ }).getByRole('listitem'),
  ).toHaveCount(2);
  const log = page.getByRole('button', { name: 'Log set without timing' });
  await log.click();
  await expect(card.getByRole('button', { name: 'Undo Bench Press set 1' })).toBeVisible();
  await expect(card.locator('.set-record')).toHaveCount(0);
  const weight = page.getByLabel('Weight Bench Press set 2', { exact: true });
  await weight.fill('105');
  await page.getByLabel('Reps Bench Press set 2', { exact: true }).fill('3');
  await page.getByRole('button', { name: 'Done editing Bench Press', exact: true }).click();
  // Two sets are never logged this fast in practice; stay clear of the double-tap guard.
  await page.waitForTimeout(700);
  await log.click();
  await expect(card.getByRole('button', { name: 'Undo Bench Press set 2' })).toBeVisible();
  await expect(card.locator('.set-record')).toHaveText('New PR');
  if (process.env.INSIGHTS_PREVIEW)
    await page.screenshot({ path: process.env.INSIGHTS_PREVIEW, animations: 'disabled' });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
