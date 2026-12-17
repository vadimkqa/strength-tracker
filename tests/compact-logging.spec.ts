import { test, expect } from '@playwright/test';
import { beginCards, stored } from './exercise-fixture';
for (const [width, height] of [
  [375, 667],
  [390, 844],
  [393, 852],
]) {
  test(`per-card labels, stable keyboard columns and uncovered focused fields at ${width}x${height}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await beginCards(page);
    await expect(page.locator('.workout-navigation .set-head')).toHaveCount(0);
    await expect(page.locator('.set-head:visible')).toHaveCount(1);
    const first = page.locator('.exercise-card').first(),
      header = first.locator('.set-head'),
      row = first.locator('.performance-row:not(.set-head)').first();
    await expect(header).toHaveText('SETREPSWEIGHT (KG)ACTION');
    expect(await header.evaluate((e) => getComputedStyle(e).position)).toBe('static');
    const inputs = row.locator('input');
    const alignment = await row.evaluate((e) => {
      const number = e.querySelector('.set-number')!.getBoundingClientRect();
      const input = e.querySelector('input')!.getBoundingClientRect();
      return Math.abs(number.top + number.height / 2 - (input.top + input.height / 2));
    });
    expect(alignment).toBeLessThan(2);
    expect(await inputs.first().getAttribute('aria-label')).toContain('Reps');
    for (const input of await inputs.all()) {
      const box = (await input.boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(
        await input.evaluate((e) => parseFloat(getComputedStyle(e).fontSize)),
      ).toBeGreaterThanOrEqual(16);
    }
    const before = await inputs.evaluateAll((els) =>
      els.map((e) => ({ x: e.getBoundingClientRect().x, width: e.getBoundingClientRect().width })),
    );
    const field = page.getByLabel('Weight Bench Press set 1', { exact: true });
    await page.evaluate(() => document.querySelector('.page-scroll')!.scrollBy(0, 40));
    // Resize the real browser viewport, so native focus scrolling can run. Merely overriding
    // visualViewport.height does not emulate native keyboard occlusion or automatic scrolling.
    await page.setViewportSize({ width, height: height - 300 });
    await field.focus();
    await expect(page.locator('html')).toHaveAttribute('data-workout-keyboard', 'true');
    await expect(page.getByRole('navigation', { name: 'Main navigation' })).toBeHidden();
    const after = await inputs.evaluateAll((els) =>
      els.map((e) => ({ x: e.getBoundingClientRect().x, width: e.getBoundingClientRect().width })),
    );
    for (let i = 0; i < 2; i++) {
      expect(after[i].x).toBeCloseTo(before[i].x, 1);
      expect(after[i].width).toBeCloseTo(before[i].width, 1);
    }
    const bubble = page.getByRole('button', { name: 'Move floating timer', exact: true });
    await expect(bubble).toBeHidden();
    expect(
      await page.locator('.workout-floating-action').evaluate((e) => getComputedStyle(e).position),
    ).toBe('static');
    await expect
      .poll(async () => {
        const r = (await field.boundingBox())!;
        return r.y >= 0 && r.y + r.height <= (await page.evaluate(() => innerHeight));
      })
      .toBe(true);
    await field.fill('67.5');
    const scroll = await page.evaluate(() => document.querySelector('.page-scroll')!.scrollTop);
    await page.getByLabel('Reps Bench Press set 1', { exact: true }).fill('9');
    expect(
      await page.evaluate(() => Math.abs(document.querySelector('.page-scroll')!.scrollTop)),
    ).toBeGreaterThan(0);
    expect(
      Math.abs(
        (await page.evaluate(() => document.querySelector('.page-scroll')!.scrollTop)) - scroll,
      ),
    ).toBeLessThan(60);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.screenshot({ path: `test-results/exercise-keyboard-${width}.png` });
    await page
      .getByLabel('Reps Bench Press set 1', { exact: true })
      .dispatchEvent('pointerdown', { clientX: 250, clientY: 200, pointerType: 'touch' });
    await page
      .getByLabel('Reps Bench Press set 1', { exact: true })
      .dispatchEvent('pointerup', { clientX: 50, clientY: 200, pointerType: 'touch' });
    await expect(page.getByRole('tab', { name: 'EXERCISES', exact: true })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await page.getByRole('button', { name: 'Done editing Bench Press', exact: true }).click();
    await page.setViewportSize({ width, height });
    await expect(page.locator('html')).not.toHaveAttribute('data-workout-keyboard', 'true');
    await expect(bubble).toBeVisible();
    const old = (await bubble.boundingBox())!;
    await page.mouse.move(old.x + old.width / 2, old.y + old.height / 2);
    await page.mouse.down();
    await page.mouse.move(width - 70, 90, { steps: 10 });
    await page.mouse.up();
    await expect(page.getByRole('navigation', { name: 'Main navigation' })).toBeVisible();
    await page.getByRole('button', { name: 'Expand Chest Dip', exact: true }).click();
    await expect(page.locator('.set-head:visible')).toHaveCount(2);
    await expect
      .poll(() =>
        page
          .locator('.exercise-card')
          .nth(1)
          .evaluate(
            (e) =>
              e.getAnimations({ subtree: true }).filter((a) => a.playState === 'running').length,
          ),
      )
      .toBe(0);
    await header.evaluate((e) => e.scrollIntoView({ block: 'start' }));
    const top = (await header.boundingBox())!.y;
    await page.evaluate(() => document.querySelector('.page-scroll')!.scrollBy(0, 100));
    expect((await header.boundingBox())!.y).toBeLessThan(top - 30);
    await first
      .locator('.exercise-toggle')
      .dispatchEvent('pointerdown', { clientX: 300, clientY: 200, pointerType: 'touch' });
    await first
      .locator('.exercise-toggle')
      .dispatchEvent('pointerup', { clientX: 70, clientY: 200, pointerType: 'touch' });
    await expect(page.getByRole('tab', { name: 'TIMER', exact: true })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expect(bubble).toHaveCount(0);
    await page.getByRole('tab', { name: 'EXERCISES', exact: true }).click();
    await expect(field).toHaveValue('67.5');
    await stored(page);
    await page.evaluate(() => document.querySelector('.page-scroll')!.scrollTo(0, 0));
    await page.screenshot({ path: `test-results/exercise-expanded-${width}.png`, fullPage: true });
  });
}
