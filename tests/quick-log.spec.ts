import { test, expect } from '@playwright/test';

test('a set is logged in one tap and survives a reload', async ({ page }) => {
  await page.goto('/strength-tracker/');
  await page.getByRole('button', { name: /^START WORKOUT/ }).click();
  const log = page.getByRole('button', { name: 'Log set without timing' });
  await expect(log).toBeDisabled();
  await page.getByLabel('Reps Bench Press set 1', { exact: true }).fill('5');
  await page.getByLabel('Weight Bench Press set 1', { exact: true }).fill('100');
  await page.getByRole('button', { name: 'Done editing Bench Press', exact: true }).click();
  await log.click();
  await expect(page.getByRole('button', { name: 'Undo Bench Press set 1' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'START NEXT SET', exact: true })).toBeVisible();
  await expect(page.locator('.save-status')).toHaveText('Saved on this device');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Undo Bench Press set 1' })).toBeVisible();
});
