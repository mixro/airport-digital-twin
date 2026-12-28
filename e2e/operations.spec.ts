import { expect, test, type Page } from '@playwright/test';

type Twin = { __twin: { control(c: object): Promise<unknown>; send(t: string, id?: string, a?: object): Promise<unknown>; snap: { alarms: { active: boolean }[] } } };
const ready = async (page: Page) => expect(page.getByTestId('clock')).toBeVisible({ timeout: 30_000 });
const step = (page: Page, seconds: number) => page.evaluate((n) => (globalThis as unknown as Twin).__twin.control({ op: 'step', seconds: n }), seconds);

test('the duty manager repairs a pump from the overview, and the header always shows the same alarms', async ({ page }) => {
  await page.goto('/?fresh&hour=9'); await ready(page);
  await expect(page.locator('[data-state]')).toHaveAttribute('data-state', 'normal');
  await page.evaluate(() => (globalThis as unknown as Twin).__twin.send('fault.add', 'P-W1', { type: 'water_pump' })); await step(page, 90);
  const same = async () => { const [a, b] = await page.evaluate(() => [document.querySelector('[data-alarms]')!.textContent, document.querySelector('[data-header-alarms]')!.textContent]); expect(b).toContain(a!); return Number(a); };
  await expect.poll(same).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Order a repair' }).first().click(); await step(page, 3000);
  await expect.poll(same, { timeout: 10_000 }).toBe(0);
  await expect(page.getByText('Nothing waits for you', { exact: false })).toBeVisible();
});
test('weather and runway can be set from the overview', async ({ page }) => {
  await page.goto('/?fresh&hour=9'); await ready(page);
  await page.getByLabel('Weather').selectOption('fog'); await step(page, 900);
  await expect(page.locator('[data-strip=status]').getByText('II', { exact: true })).toBeVisible({ timeout: 10_000 });
  await page.getByLabel('Runway').selectOption('27'); await expect(page.getByLabel('Runway')).toHaveValue('27', { timeout: 10_000 });
});
test('a flight with cargo can go first, and an accident gets a tow truck', async ({ page }) => {
  await page.goto('/cargo?fresh&hour=9'); await ready(page);
  await page.getByRole('button', { name: 'Put first' }).first().click(); await expect(page.locator('[data-cargo]').getByRole('button').filter({ hasNotText: /Put first|Wait/ }).first()).toBeVisible({ timeout: 10_000 });
  await page.evaluate(() => (globalThis as unknown as Twin).__twin.send('fault.add', 'ROAD-1', { type: 'road_accident', severity: 1 })); await step(page, 120);
  await page.getByRole('button', { name: 'Send a tow truck' }).first().click(); await expect(page.getByText(/tow truck/i).nth(1)).toBeVisible();
});
test('reports say when the history is synthetic, and can be saved', async ({ page }) => {
  await page.goto('/reports?fresh&hour=9'); await ready(page); await expect(page.locator('[data-source=live]')).toBeVisible();
  await page.locator('select').filter({ hasText: 'Last 30 days' }).selectOption('30'); await expect(page.locator('[data-source=synthetic]')).toBeVisible({ timeout: 10_000 });
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save as CSV' }).click()]); expect(file.suggestedFilename()).toBe('mr0-punct-30.csv');
  const text = await (await import('node:fs/promises')).readFile((await file.path())!, 'utf8'); expect(text.split('\r\n')).toHaveLength(32); expect(text).toContain('synthetic history');
});
