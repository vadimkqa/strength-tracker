import { test, expect, type Page } from '@playwright/test';
import { createWorkout, emptyData } from '../src/data';

async function seed(page: Page, daysAgo: number[]) {
  const d = emptyData();
  d.history = daysAgo.map((days) => {
    const finished = Date.now() - days * 86_400_000;
    const w = createWorkout('tuesday', 'heavy', d.plan, finished - 3_600_000);
    Object.assign(w.exercises[0].sets[0], { weight: '100', reps: '5', done: true });
    return { ...w, id: `session-${days}`, displayName: `Session ${days}`, finished };
  });
  await page.addInitScript((d) => {
    if (!localStorage.getItem('strength-tracker-v1'))
      localStorage.setItem('strength-tracker-v1', JSON.stringify(d));
    // Exercise the plain download path without native file dialogs.
    Object.defineProperty(window, 'showSaveFilePicker', { configurable: true, value: undefined });
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: undefined });
  }, d);
  await page.goto('/strength-tracker/');
  await page.getByRole('button', { name: 'Progress', exact: true }).click();
}
const titles = (page: Page) => page.locator('main h3').allTextContents();

test('an overdue backup is announced and saving one clears the reminder across reloads', async ({
  page,
}) => {
  await seed(page, [1, 9]);
  const reminder = page.getByRole('complementary', { name: 'Backup reminder' });
  await expect(reminder).toContainText('2 new or edited workouts have no recorded backup');
  await expect(page.locator('.backup-dot')).toBeVisible();
  await reminder.getByRole('button', { name: 'Back up now' }).click();
  await expect(page.getByText('No backup recorded yet')).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save Data', exact: true }).click();
  await download;
  await expect(page.getByText(/^Last backup: /)).toBeVisible();
  await expect(page.locator('.backup-dot')).toHaveCount(0);
  await page.reload();
  await page.getByRole('button', { name: 'Progress', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Session 9' })).toBeVisible();
  await expect(reminder).toHaveCount(0);
});

test('a deleted session can be undone after changing tabs and stays restored after reload', async ({
  page,
}) => {
  await seed(page, [1, 2, 3]);
  page.on('dialog', (dialog) => dialog.accept());
  await expect(page.locator('.backup-reminder')).toHaveCount(0);
  await page.getByText('Session options', { exact: true }).nth(1).click();
  await page.getByRole('button', { name: 'Delete session', exact: true }).click();
  const undo = page.getByRole('button', { name: 'Undo', exact: true });
  await expect(undo).toBeInViewport();
  expect(await titles(page)).toEqual(['Session 1', 'Session 3']);
  await page.getByRole('button', { name: 'PRs', exact: true }).click();
  await expect(undo).toHaveCount(0);
  await page.getByRole('button', { name: 'Progress', exact: true }).click();
  await undo.click();
  await expect(undo).toHaveCount(0);
  await expect(page.locator('.streak-celebration')).toHaveCount(0);
  expect(await titles(page)).toEqual(['Session 1', 'Session 2', 'Session 3']);
  await expect(page.locator('.save-status')).toHaveText('Saved on this device');
  await page.reload();
  await page.getByRole('button', { name: 'Progress', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Session 2' })).toBeVisible();
});
