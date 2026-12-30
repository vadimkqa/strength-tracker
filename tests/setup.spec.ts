import { expect, test } from '@playwright/test';

// A new user's phone: nothing stored, US region.
test.use({
  storageState: { cookies: [], origins: [] },
  locale: 'en-US',
  timezoneId: 'America/New_York',
});

test('a new user picks pounds and a plan, trains, and sees it in progress', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-03-04T17:00:00Z') });
  page.on('dialog', (d) => d.accept());
  await page.goto('/strength-tracker/');
  await expect(page.getByRole('heading', { name: 'Set up your training' })).toBeVisible();
  await expect(page.getByRole('navigation')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Pounds' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.getByRole('button', { name: '4 days', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Start with Upper Lower, 4 days' })).toBeVisible();
  await page.getByRole('button', { name: 'Dumbbells' }).click();
  await page.getByRole('button', { name: 'Start with Dumbbells at Home, 3 days' }).click();

  // Wednesday opens the plan's Wednesday workout.
  await expect(page.locator('[data-selected="true"], .workout-card').first()).toBeVisible();
  await page.getByRole('button', { name: /START WORKOUT/ }).click();
  await expect(page.getByRole('heading', { name: 'Home B' })).toBeVisible();
  await expect(page.getByText('WEIGHT (LB)').first()).toBeVisible();
  const card = page.locator('[data-exercise-id]').first();
  await card.getByText('How to do it').click();
  await expect(card.getByText('Push your hips back with a flat back.')).toBeVisible();
  await card.locator('input').and(card.getByLabel(/reps/i)).first().fill('10');
  await card
    .locator('input')
    .and(card.getByLabel(/weight/i))
    .first()
    .fill('40');
  await expect(page.getByRole('button', { name: 'Increase weight by 2.5 lb' })).toBeVisible();
  await page.locator('input:focus').blur();
  await page.getByRole('button', { name: 'Log set without timing' }).click();
  await page.getByRole('button', { name: 'Finish & save workout' }).click();
  await expect(page.locator('.completion-screen')).toBeVisible();
  await page.getByRole('button', { name: 'Progress' }).click();
  await expect(page.getByRole('heading', { name: '400 lb lifted' })).toBeVisible();
  const balance = page.getByRole('region', { name: 'Sets per muscle' });
  await expect(balance.getByRole('listitem').filter({ hasText: 'Hamstrings' })).toContainText('1');

  await page.reload();
  await expect(page.getByRole('navigation')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Set up your training' })).toHaveCount(0);
});

test('adds a library exercise by muscle during a workout', async ({ page }) => {
  await page.goto('/strength-tracker/');
  await page.getByRole('button', { name: /^Start with/ }).click();
  await page.getByRole('button', { name: /START WORKOUT/ }).click();
  await page.getByRole('button', { name: 'Add exercise' }).click();
  await page.getByRole('button', { name: 'Triceps', exact: true }).click();
  const library = page.getByRole('group', { name: 'Exercise library' });
  await expect(library.getByRole('button', { name: /Bench Press Chest/ })).toHaveCount(0);
  await library.getByRole('button', { name: /Skull Crusher/ }).click();
  await expect(page.locator('[data-exercise-id]').last()).toContainText('Skull Crusher');
});

test('own plan opens Settings, and body weight can be saved and deleted', async ({ page }) => {
  page.on('dialog', (d) => d.accept());
  await page.goto('/strength-tracker/');
  await page.getByText('I have my own plan').click();
  await page.getByRole('button', { name: 'Open Settings' }).click();
  await expect(page.getByRole('heading', { name: 'Settings.' })).toBeVisible();
  const unit = page.getByRole('region', { name: 'Weight unit' });
  await unit.getByRole('button', { name: 'Kilograms' }).click();
  await expect(unit.getByRole('button', { name: 'Kilograms' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await unit.getByRole('button', { name: 'Pounds' }).click();
  await page.getByRole('button', { name: 'Progress' }).click();
  const card = page.getByRole('region', { name: 'Body weight' });
  await card.getByLabel('Today (lb)').fill('180,5');
  await card.getByRole('button', { name: 'Save weight' }).click();
  await expect(card.locator('.body-weight-latest')).toContainText('180.5 lb');
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(unit.getByRole('button', { name: 'Kilograms' })).toBeDisabled();
  await page.getByRole('button', { name: 'Progress' }).click();
  await card.getByText('All entries').click();
  await card.getByRole('button', { name: /^Delete body weight/ }).click();
  await expect(card.locator('.body-weight-latest')).toHaveCount(0);
});

test('setup fits a small phone without sideways scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/strength-tracker/');
  await expect(page.getByRole('button', { name: /^Start with/ })).toBeInViewport();
  const overflow = await page
    .locator('.page-scroll')
    .evaluate((e) => e.scrollWidth - e.clientWidth);
  expect(overflow).toBe(0);
  for (const button of await page.locator('.setup button:visible').all())
    expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(38);
});
