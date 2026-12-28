import { expect, test, type Page } from '@playwright/test';

const ready = async (page: Page) => expect(page.getByTestId('clock')).toBeVisible({ timeout: 30_000 });
const step = (page: Page, seconds: number) => page.evaluate((n) => (globalThis as unknown as { __twin: { control(c: object): Promise<unknown> } }).__twin.control({ op: 'step', seconds: n }), seconds);

test('the fuel emergency stop works from the press to the reset', async ({ page }) => {
  await page.goto('/fuel?fresh&hour=9'); await ready(page);
  const stop = page.locator('section').filter({ has: page.getByRole('button', { name: 'Press the emergency stop' }) });
  await stop.getByRole('button', { name: 'Press the emergency stop' }).click();
  await expect(stop.getByRole('button', { name: 'Reset the emergency stop' })).toBeEnabled({ timeout: 10_000 });
  await step(page, 60);
  await expect(page.locator('svg').getByText(/emergency stop/i).first()).toBeVisible();
  await stop.getByRole('button', { name: 'Reset the emergency stop' }).click();
  await expect(stop.getByRole('button', { name: 'Press the emergency stop' })).toBeEnabled({ timeout: 10_000 });
});

test('a fire alarm runs through its plan and can be reset only after the check', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto('/fire?fresh&hour=9'); await ready(page);
  await page.locator('table').getByRole('button', { name: 'Pier A gates' }).click();
  await page.getByRole('button', { name: 'Start the alarm' }).first().click();
  await expect(page.getByText('fire alarm').first()).toBeVisible({ timeout: 10_000 });
  await step(page, 120);
  await expect(page.getByText(/^after \d+ s$/).first()).toBeVisible({ timeout: 10_000 });
  const reset = page.getByRole('button', { name: 'Reset the alarm' }).first(), row = page.locator('tr').filter({ hasText: 'Pier A gates' });
  await reset.click(); await expect(row.getByText('fire alarm')).toBeVisible(); // refused: nobody has checked the zone yet
  await step(page, 420);
  await expect(row.getByText('fire alarm')).toBeHidden({ timeout: 10_000 }); await reset.click();
  await expect(row.getByText('normal')).toBeVisible({ timeout: 10_000 });
});

test('a rescue drill reaches the end of the runway in time', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto('/rescue?fresh&hour=9'); await ready(page);
  await page.getByRole('button', { name: 'Start the drill' }).click();
  await expect(page.getByText('crew gets ready').first()).toBeVisible({ timeout: 10_000 });
  await step(page, 185);
  await expect(page.getByText('at the place').first()).toBeVisible({ timeout: 10_000 });
  await page.getByRole('button', { name: 'End the drill' }).click();
  await expect(page.getByText('on the way back').first()).toBeVisible({ timeout: 10_000 });
});
