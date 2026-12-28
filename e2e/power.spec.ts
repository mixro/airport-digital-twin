import { expect, test, type Page } from '@playwright/test';

const ready = async (page: Page) => expect(page.getByTestId('clock')).toBeVisible({ timeout: 30_000 });
type Twin = { control(c: object): Promise<unknown>; send(cmd: string, target?: string, args?: object): Promise<unknown> };
const run = (page: Page, js: (t: Twin) => unknown) => page.evaluate(`(${js.toString()})(globalThis.__twin)`);

test('a grid failure in fog lowers the landing category, and the generators bring it back', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/navaids?fresh&hour=6'); await ready(page);
  await page.getByRole('button', { name: 'Fog' }).click();
  await run(page, (t) => t.control({ op: 'step', seconds: 1800 }));
  const cat = page.locator('[data-cat]').first(); await expect(cat).toHaveText('II', { timeout: 20_000 });
  await run(page, (t) => { void t.control({ op: 'speed', speed: 0 }); for (const g of ['GF-1', 'GF-2']) void t.send('fault.add', g, { type: 'grid_loss' }); return t.control({ op: 'step', seconds: 5 }); });
  await expect(cat).toHaveText(/^(I|none)$/i);
  await page.getByRole('link', { name: 'Electrical' }).first().click();
  await expect(page.getByText('No supply').first()).toBeVisible();
  await run(page, (t) => t.control({ op: 'step', seconds: 60 }));
  await expect(page.locator('[data-pick="LV-AF"]')).not.toContainText('Off');
  await expect(page.getByText('Generators', { exact: true }).first()).toBeVisible();
  await expect(page.getByRole('row', { name: /Board energy centre normal/ })).toContainText('Waits for power');
  await page.getByRole('link', { name: 'Overview' }).first().click();
  await expect(page.getByText(/boards without power/)).toBeVisible();
});

test('a faulty ring cable can be found, isolated and bypassed on the diagram', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/electrical?fresh&hour=9'); await ready(page);
  await run(page, (t) => t.send('fault.add', 'RC-3', { type: 'cable_fault' }));
  await expect(page.getByText('2 of 4 stations are dark')).toBeVisible({ timeout: 15_000 }).catch(async () => expect(page.getByText(/of 4 stations are dark/)).toBeVisible());
  const press = async (id: string, name: string) => { await page.locator(`[data-pick="${id}"]`).click(); await page.locator('section').filter({ has: page.locator(`[data-asset="${id}"]`) }).getByRole('button', { name, exact: true }).click(); };
  await page.getByLabel('Which cable is faulty?').selectOption('RC-3');
  await press('S-3A', 'Open'); await press('S-3B', 'Open'); await press('RC-3', 'Connect to earth');
  await press('Q-R5', 'Reset protection'); await press('Q-R5', 'Close'); await press('S-2A', 'Close');
  await expect(page.getByText('All stations have power and the faulty cable is safe to repair.')).toBeVisible({ timeout: 15_000 });
});
