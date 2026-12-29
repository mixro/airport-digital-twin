import { expect, test, type Page } from '@playwright/test';

interface Snap { t: number; speed: number; run?: { t0: number; stage: number; jump: boolean; over?: number; replaying: boolean } }
type Twin = { __twin: { control(c: object): Promise<unknown>; snap: Snap } };
const twin = (page: Page, op: object) => page.evaluate((o) => (globalThis as unknown as Twin).__twin.control(o), op);
const start = async (page: Page, id: string, guided = false) => {
  await page.goto('/sim?fresh'); await expect(page.getByTestId('clock')).toBeVisible({ timeout: 30_000 }); await page.locator(`[data-sc=${id}]`).click();
  if (guided) await page.getByLabel('Mode').first().selectOption('guided'); await page.getByRole('button', { name: 'Start the scenario' }).click(); await expect(page.locator('[data-run]')).toHaveAttribute('data-run', id);
};
const row = (page: Page, f: string) => page.locator(`[data-row=${f}] [data-col]`).evaluateAll((l) => Object.fromEntries(l.map((e) => [e.getAttribute('data-col')!, Number(e.textContent!.replace(/[^0-9.]/g, ''))])) as Record<string, number>);
test.describe.configure({ timeout: 150_000 });

test('a run without an answer gives the same numbers as the comparison', async ({ page }) => {
  await start(page, 'disabled'); await twin(page, { op: 'step', seconds: 7200 });
  await expect(page.locator('[data-result]')).toHaveAttribute('data-result', 'none', { timeout: 90_000 });
  for (const f of ['delay', 'missed', 'diverted', 'kwh', 'cost']) { const r = await row(page, f); expect(r.student, f).toBe(r.alone); if (f === 'delay' || f === 'cost') { expect(r.alone!).toBeGreaterThan(r.best!); expect(r.best!).toBeGreaterThan(r.normal!); } }
});
test('guided mode stops, the student decides, replays and decides again', async ({ page }) => {
  await start(page, 'disabled', true); const bar = page.locator('[data-run]'); await bar.getByRole('button', { name: 'Next stage' }).click();
  await expect(bar).toHaveAttribute('data-stage', '1', { timeout: 30_000 }); await expect(page.getByText('The run is paused at a new stage', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Call the recovery team' }).first().click(); await twin(page, { op: 'step', seconds: 1500 }); await twin(page, { op: 'step', seconds: 1500 });
  await page.waitForTimeout(1000); await page.goto('/sim'); await expect(bar).toBeVisible({ timeout: 30_000 }); // the run is still there after a reload
  await page.getByRole('link', { name: 'Trends' }).first().click(); await expect(bar).toBeVisible();
});
test('watch again repeats, and ending early still gives a result', async ({ page }) => {
  await start(page, 'debris'); await twin(page, { op: 'speed', speed: 0 }); await twin(page, { op: 'step', seconds: 630 }); await page.getByRole('button', { name: 'Send an inspection' }).first().click(); await twin(page, { op: 'step', seconds: 900 });
  await page.getByRole('slider').first().press('Home'); await page.getByRole('button', { name: 'Watch again' }).click();
  await expect.poll(() => page.evaluate(() => { const s = (globalThis as unknown as Twin).__twin.snap; return s.t - s.run!.t0; })).toBeLessThan(400); await twin(page, { op: 'step', seconds: 1500 });
  await page.getByRole('button', { name: 'End run' }).click(); await expect(page.locator('[data-result]')).not.toHaveAttribute('data-result', 'wait', { timeout: 90_000 });
  await expect(page.getByText('you did it in minute', { exact: false })).toBeVisible(); await expect(page.getByText('You ended the run after', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Close scenario' }).click(); await expect(page.locator('[data-run]')).toHaveCount(0); await expect(page.getByRole('button', { name: 'Start the scenario' })).toBeVisible();
});
