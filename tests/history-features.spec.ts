import { test, expect } from '@playwright/test';
import { createWorkout, emptyData } from '../src/data';

test('the calendar shows training days and history can be searched', async ({ page }) => {
  const now = Date.parse('2026-12-15T12:00:00Z');
  const d = emptyData();
  d.history = [
    ['Tuesday · Bench focus', 1],
    ['Sunday · Legs', 3],
  ].map(([name, ago]) => {
    const finished = now - Number(ago) * 86_400_000;
    const w = createWorkout(String(name), 'heavy', d.plan, finished - 3_600_000);
    return { ...w, finished, displayName: String(name) };
  });
  await page.clock.setSystemTime(now);
  await page.addInitScript((d) => {
    localStorage.setItem('strength-tracker-v1', JSON.stringify(d));
  }, d);
  await page.goto('/strength-tracker/');
  await page.getByRole('button', { name: 'Progress', exact: true }).click();
  const month = page.locator('.training-month');
  await expect(month).toContainText('2 training days');
  await month.getByRole('button', { name: /14.*trained/ }).click();
  await expect(month.getByRole('status')).toContainText('Bench focus');
  await month.getByRole('button', { name: 'Previous month' }).click();
  await expect(month).toContainText('0 training days');
  const search = page.getByRole('searchbox', { name: 'Search history' });
  await search.fill('legs');
  await expect(page.locator('main h3')).toHaveText(['Sunday · Legs']);
  await expect(page.getByRole('button', { name: 'Delete session' })).toHaveCount(0);
  await search.fill('zzz');
  await expect(page.getByText('No sessions match')).toBeVisible();
  await search.fill('');
  await expect(page.getByRole('button', { name: 'Delete session' })).toHaveCount(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('the timer shows the next barbell load per side', async ({ page }) => {
  await page.goto('/strength-tracker/');
  await page.getByRole('button', { name: /^START WORKOUT/ }).click();
  await page.getByLabel('Reps Bench Press set 1', { exact: true }).fill('5');
  await page.getByLabel('Weight Bench Press set 1', { exact: true }).fill('100');
  await page.getByRole('button', { name: 'Done editing Bench Press', exact: true }).click();
  await page.getByRole('tab', { name: 'TIMER', exact: true }).click();
  await expect(page.locator('.next-load')).toContainText('100 kg × 5');
  await expect(page.locator('.next-load')).toContainText('Per side: 25 + 15 kg');
});
