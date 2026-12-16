import { recordIdentity, originalEquipment } from '../src/equipment';
import { test, expect } from '@playwright/test';
import { cardFixture, stored } from './exercise-fixture';
test('cancel and save an overnight correction from Progress, then reopen', async ({ page }) => {
  const data = cardFixture(),
    w = data.history[0];
  const group = originalEquipment();
  group.variants.push({ id: 'cable', name: 'Cable' });
  data.equipment = { [recordIdentity(w.exercises[0])]: group };
  await page.clock.setSystemTime(new Date('2026-10-14T10:00Z'));
  w.started = Date.parse('2026-10-12T16:00:00Z');
  w.finished = w.started + 49805000;
  await page.addInitScript((d) => {
    if (!localStorage.getItem('strength-tracker-v1'))
      localStorage.setItem('strength-tracker-v1', JSON.stringify(d));
    Object.defineProperty(navigator, 'standalone', { value: true, configurable: true });
  }, data);
  await page.goto('/strength-tracker/');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await button('Progress').click();
  await button('View workout summary').click();
  await button('Edit Workout').click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Start time').fill('23:30:00');
  await dialog.getByLabel('End time').fill('00:30:00');
  await expect(dialog.getByLabel('Hours')).toHaveValue('01');
  page.once('dialog', (d) => d.accept());
  await button('Cancel').click();
  expect((await stored(page)).history).toEqual(data.history);
  await button('Edit Workout').click();
  await dialog.getByLabel('Hours').fill('1');
  await expect(dialog.getByLabel('Workout date')).toHaveValue('2026-10-12');
  await dialog.getByLabel('weight Bench Press set 1').fill('62,125');
  await dialog.getByLabel('Equipment Bench Press set 1').selectOption('cable');
  await dialog.getByRole('heading').first().click();
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  if (process.env.EDIT_PREVIEW) await page.screenshot({ path: process.env.EDIT_PREVIEW });
  await button('Remove Bench Press set 2').click();
  await button('+ Add set').first().click();
  await dialog.getByLabel('reps Bench Press set 2').fill('9');
  await dialog.getByLabel('weight Bench Press set 2').fill('40');
  await dialog.getByLabel('Completed Bench Press set 2').check();
  await dialog.getByLabel('Workout notes').fill('New grip');
  await button('Save changes').click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId('completion-duration')).toHaveText('01:50:05');
  await stored(page);
  await page.reload();
  const after = await stored(page);
  expect(after.history).toHaveLength(1);
  expect(after.history[0]).toMatchObject({
    id: w.id,
    savedAt: w.finished,
    finished: w.started + 6605000,
  });
  expect(after.history[0].notes).toBe('New grip');
  expect(after.history[0].exercises[0].sets).toMatchObject([
    { weight: '62.125', variantId: 'cable' },
    { weight: '40', reps: '9', done: true },
  ]);
});
