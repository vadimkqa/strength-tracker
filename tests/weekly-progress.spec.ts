import { test, expect } from '@playwright/test';
import { createWorkout, emptyData } from '../src/data';

test('Progress shows this week against earlier weeks and each bar can be inspected', async ({
  page,
}) => {
  const now = Date.parse('2026-07-15T12:00:00Z');
  const d = emptyData();
  d.history = [1, 8].map((ago) => {
    const finished = now - ago * 86_400_000;
    const w = createWorkout('Tuesday · Bench focus', 'heavy', d.plan, finished - 3_600_000);
    Object.assign(w.exercises[0].sets[0], { weight: '100', reps: String(ago), done: true });
    return { ...w, finished };
  });
  await page.clock.setSystemTime(now);
  await page.addInitScript((d) => {
    localStorage.setItem('strength-tracker-v1', JSON.stringify(d));
  }, d);
  await page.goto('/strength-tracker/');
  await page.getByRole('button', { name: 'Progress', exact: true }).click();
  const card = page.locator('.weekly');
  await expect(card.getByRole('heading')).toHaveText('100 kg lifted');
  await expect(card).toContainText('last week 800 kg');
  await expect(card.locator('.weekly-bars button')).toHaveCount(8);
  await card.locator('.weekly-bars button').nth(6).click();
  await expect(card.getByRole('status')).toContainText('800 kg · 1 set · 1 workout');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
