import { test, expect, type Page } from '@playwright/test';

const running = (page: Page, selector: string) =>
  page.locator(selector).evaluate((element) => element.getAnimations().length);

test('the card stack follows the finger and settles on release', async ({ page }) => {
  await page.goto('/strength-tracker/');
  const stack = page.locator('.playing-stack'),
    front = page.locator('.stack-front'),
    name = await front.getAttribute('aria-label');
  const box = (await front.boundingBox())!,
    y = box.y + 80,
    x = box.x + box.width / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 120, y, { steps: 8 });
  await expect(stack).toHaveClass(/is-dragging/);
  expect(
    await stack.evaluate((e) => Number(e.style.getPropertyValue('--pull-next'))),
  ).toBeGreaterThan(0.4);
  await page.mouse.up();
  await expect(stack).not.toHaveClass(/is-dragging/);
  await expect(page.locator('.stack-front')).not.toHaveAttribute('aria-label', name!);
});

test('page switches animate and leave no transform behind', async ({ page }) => {
  await page.goto('/strength-tracker/');
  await page.getByRole('button', { name: 'Progress', exact: true }).click();
  expect(await running(page, 'main')).toBe(1);
  await expect.poll(() => running(page, 'main')).toBe(0);
  await expect(page.locator('main')).toHaveCSS('transform', 'none');
});

test('reduced motion switches pages without animation', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/strength-tracker/');
  await page.getByRole('button', { name: 'Progress', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Your progress.' })).toBeVisible();
  expect(await running(page, 'main')).toBe(0);
});

test('a long history mounts in batches and every session stays reachable by scrolling', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const history = Array.from({ length: 60 }, (_, i) => ({
      id: `w${i}`,
      name: 'tuesday',
      displayName: `Session ${i + 1}`,
      week: 'heavy',
      started: Date.now() - (i + 1) * 86_400_000 - 3_600_000,
      finished: Date.now() - (i + 1) * 86_400_000,
      restEnd: null,
      restSeconds: null,
      exercises: [],
    }));
    localStorage.setItem(
      'strength-tracker-v1',
      JSON.stringify({ active: null, week: 'heavy', restDefault: 120, history }),
    );
  });
  await page.goto('/strength-tracker/');
  await page.getByRole('button', { name: 'Progress', exact: true }).click();
  const titles = page.locator('main h3');
  await expect(titles.first()).toHaveText('Session 1');
  expect(await titles.count()).toBeLessThan(60);
  await expect
    .poll(async () => {
      await page.locator('.page-scroll').evaluate((e) => e.scrollTo(0, e.scrollHeight));
      return titles.count();
    })
    .toBe(60);
  await expect(page.getByRole('button', { name: 'Show older workouts' })).toHaveCount(0);
});
