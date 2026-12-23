import { test, expect } from '@playwright/test';

test('the timer shows the planned rest, marks it complete and holds the screen awake', async ({
  page,
}) => {
  await page.clock.install();
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'wakeLock', {
      configurable: true,
      value: {
        request: async () => {
          (window as any).__wake = ((window as any).__wake || 0) + 1;
          return { released: false, release: async () => {} };
        },
      },
    });
  });
  await page.goto('/strength-tracker/');
  await page.getByRole('button', { name: /^START WORKOUT/ }).click();
  await page.getByRole('button', { name: 'START SET', exact: true }).click();
  await page.clock.fastForward(2000);
  await page.getByRole('button', { name: 'STOP SET', exact: true }).click();
  await page.getByRole('tab', { name: 'TIMER', exact: true }).click();
  const rest = page.locator('.rest-target');
  await expect(rest).toContainText('Planned rest 03:00');
  await page.clock.fastForward(181_000);
  await expect(rest).toContainText('Rest complete');
  await expect(page.getByRole('timer', { name: 'Phase stopwatch' })).toHaveText(/03:0/);
  await page.getByRole('tab', { name: 'EXERCISES', exact: true }).click();
  await expect(page.locator('.timer-bubble')).toHaveClass(/rest-over/);
  expect(await page.evaluate(() => (window as any).__wake)).toBeGreaterThan(0);
});
