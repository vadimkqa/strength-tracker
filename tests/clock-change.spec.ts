import { test, expect } from '@playwright/test';

test('START and STOP respond after the device clock is corrected backwards', async ({ page }) => {
  const at = Date.parse('2026-11-10T12:00:00Z');
  await page.clock.setSystemTime(at);
  await page.goto('/strength-tracker/');
  await page.getByRole('button', { name: /^START WORKOUT/ }).click();
  await page.getByRole('button', { name: 'START SET', exact: true }).click();
  await page.clock.setSystemTime(at - 3_600_000);
  await page.getByRole('button', { name: 'STOP SET', exact: true }).click();
  await expect(page.getByText(/Set timing saved/)).toBeVisible();
  await page.clock.setSystemTime(at - 7_200_000);
  await page.getByRole('button', { name: 'START NEXT SET', exact: true }).click();
  await expect(page.getByRole('button', { name: 'STOP SET', exact: true })).toBeVisible();
});
