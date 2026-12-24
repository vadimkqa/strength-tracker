import { test, expect, type Page } from '@playwright/test';
import { seedProgression } from './progression-fixture';
import { stored, advanceClock } from './exercise-fixture';
import { recordIdentity } from '../src/equipment';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const edit = (page: Page) => button(page, 'Edit Bench Press').click();
async function nameVariant(page: Page, action: string, name: string) {
  await button(page, action).click();
  await page.getByLabel('Equipment name').fill(name);
  await button(page, 'Save').click();
}
async function configure(page: Page) {
  await edit(page);
  await button(page, 'Equipment variants').click();
  await nameVariant(page, 'Rename Original', 'Barbell');
  await nameVariant(page, '+ Add variant', 'Smith machine');
  await nameVariant(page, 'Rename Smith machine', 'Smith');
}
test('switch before and between imported sets, retain equipment across reload and save once', async ({
  page,
}) => {
  const before = await seedProgression(page);
  await configure(page);
  await button(page, 'Set Smith as default').click();
  await edit(page);
  await button(page, 'Smith').click();
  const weight = page.getByLabel('Weight Bench Press set 1', { exact: true });
  await expect(weight).toHaveValue('');
  await expect(page.locator('.previous-set').first()).toHaveText('No previous performance');
  await page.locator('.exercise-progression summary').click();
  await expect(page.locator('.exercise-progression')).toContainText('Not enough history');
  await button(page, 'Barbell').click();
  await expect(weight).toHaveValue('100');
  await expect(page.locator('.previous-set').first()).toContainText('100 kg × 6');
  if (process.env.EQUIPMENT_PREVIEWS)
    await page.screenshot({ path: process.env.EQUIPMENT_PREVIEWS + '/equipment.png' });
  await page.getByLabel('Set options for Bench Press').click();
  await button(page, 'Complete Bench Press set 1').click();
  await button(page, 'Smith').click();
  await page.getByLabel('Weight Bench Press set 2', { exact: true }).fill('55.125');
  await page.getByLabel('Reps Bench Press set 2', { exact: true }).fill('8');
  await stored(page);
  await page.reload();
  await expect(button(page, 'Smith')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.equipment-tag')).toHaveText('Barbell');
  await page.getByLabel('Set options for Bench Press').click();
  await button(page, 'Complete Bench Press set 2').click();
  page.on('dialog', (d) => d.accept());
  await button(page, 'Finish & save workout').click();
  await page.locator('.completion-exercises summary').click();
  await expect(page.locator('.completion-exercises li')).toHaveText([
    /Barbell.*100 kg/,
    /Smith.*55.125 kg/,
  ]);
  const after = await stored(page);
  expect(after.history.slice(1)).toEqual(before.history);
  expect(after.history[0].exercises).toHaveLength(1);
  expect(after.plan).toEqual(before.plan);
  expect(after.history[0].exercises[0].sets.map((s: any) => s.variantId)).toEqual(
    after.equipment[recordIdentity(before.active!.exercises[0])].variants.map((v: any) => v.id),
  );
});
test('narrow screen dropdown, archive, running lock and preserved draft', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await seedProgression(page);
  await configure(page);
  await nameVariant(page, '+ Add variant', 'Machine 1');
  await nameVariant(page, '+ Add variant', 'Machine 2');
  await expect(page.locator('select.equipment-picker option')).toHaveCount(4);
  await button(page, 'Archive Machine 2').click();
  await expect(button(page, 'Restore Machine 2')).toBeVisible();
  await edit(page);
  const weight = page.getByLabel('Weight Bench Press set 1', { exact: true });
  await weight.fill('7.125');
  await button(page, 'Smith').click();
  await expect(weight).toHaveValue('7.125');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await advanceClock(page);
  await button(page, 'START SET').click();
  await expect(button(page, 'Barbell')).toBeDisabled();
  await expect(button(page, 'STOP SET')).toBeVisible();
});
test('one parent record, separate equipment charts and empty history', async ({ page }) => {
  await seedProgression(page, true, '', (d) => {
    const key = recordIdentity(d.active!.exercises[0]);
    d.equipment = {
      [key]: {
        defaultId: 'original',
        variants: [
          { id: 'original', name: 'Barbell' },
          { id: 'smith', name: 'Smith' },
          { id: 'cable', name: 'Cable' },
        ],
      },
    };
    for (const [i, w] of d.history.entries()) {
      w.exercises[0].sets[0].weight = String(95 + 5 * i);
      Object.assign(w.exercises[0].sets[1], { variantId: 'smith', weight: String(50 + 5 * i) });
    }
  });
  await button(page, 'PRs').click();
  await expect(page.locator('.pr-exercise-row')).toHaveCount(1);
  await button(page, 'View records for Bench Press').click();
  await expect(page.locator('.pr-summary')).toContainText('100 kg');
  await button(page, 'Smith').click();
  await expect(page.locator('.pr-summary')).toContainText('55 kg');
  await expect(page.locator('.pr-chart-plot circle')).toHaveCount(2);
  await expect(page.locator('.pr-chart-value')).toContainText('69.667');
  if (process.env.EQUIPMENT_PREVIEWS)
    await page.screenshot({ path: process.env.EQUIPMENT_PREVIEWS + '/records.png' });
  if (process.env.EQUIPMENT_PREVIEWS) {
    await page.locator('.pr-chart').evaluate((el) => el.scrollIntoView({ block: 'start' }));
    await page.screenshot({ path: process.env.EQUIPMENT_PREVIEWS + '/chart.png' });
  }
  await button(page, 'Cable').click();
  await expect(page.getByText(/No previous performance/)).toBeVisible();
  await expect(page.locator('.pr-chart')).toHaveCount(0);
});
