import { expect, test } from '@playwright/test';

const file = (body: string) => ({
  name: 'strong.csv',
  mimeType: 'text/csv',
  buffer: Buffer.from(
    'Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds,Notes,Workout Notes,RPE\n' +
      body,
  ),
});
const ROWS = `2026-03-02 17:30:00,Old Push Day,1h 5m,Bench Press (Barbell),1,220,5,0,0,,,
2026-03-04 18:00:00,Old Pull Day,45m,Pull Up,1,0,9,0,0,,,
`;

test('brings workouts from another app after a review, once', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Settings' }).click();
  const card = page.getByRole('region', { name: 'Switching from another app?' });
  const input = card.getByLabel('Choose workout CSV file');

  await input.setInputFiles(file(ROWS.replace('2026-03-04', '04/03/2026')));
  await expect(card.getByRole('alert')).toContainText('Row 3');

  await input.setInputFiles(file(ROWS));
  await expect(card.getByRole('heading', { name: '2 workouts, 2 sets' })).toBeVisible();
  await expect(card.getByText('2 Mar 2026 to 4 Mar 2026')).toBeVisible();
  const add = card.getByRole('button', { name: 'Add to my history' });
  // The file does not say kg or lb, so nothing can be added before the person chooses.
  await expect(add).toBeDisabled();
  await card.getByRole('button', { name: 'Pounds' }).click();
  await expect(card.getByText('Weights are converted from lb to kg.')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await add.click();
  await expect(card.getByRole('status')).toContainText('Added 2 workouts');

  await input.setInputFiles(file(ROWS));
  await card.getByRole('button', { name: 'Pounds' }).click();
  await expect(card.getByRole('button', { name: 'Nothing new to add' })).toBeDisabled();
  await card.getByRole('button', { name: 'Cancel' }).click();

  await page.reload();
  await page.getByRole('button', { name: 'Progress' }).click();
  await expect(page.getByText('Old Push Day')).toBeVisible();
  await page.getByRole('button', { name: 'PRs' }).click();
  await page.getByRole('button', { name: 'All exercises' }).click();
  await expect(page.getByText('99.79 kg × 5')).toBeVisible();
});
