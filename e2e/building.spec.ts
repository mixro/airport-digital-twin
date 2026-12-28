import { expect, test, type Page } from '@playwright/test';

const ready = async (page: Page) => expect(page.getByTestId('clock')).toBeVisible({ timeout: 30_000 });
const step = (page: Page, seconds: number) => page.evaluate((n) => (globalThis as unknown as { __twin: { control(c: object): Promise<unknown> } }).__twin.control({ op: 'step', seconds: n }), seconds);

test('a strong controller makes the air swing, good values calm it', async ({ page }) => {
  await page.goto('/hvac?fresh&hour=11'); await ready(page);
  await page.getByRole('button', { name: 'Try: too strong' }).click(); await step(page, 600);
  await expect(page.getByText(/The air swings by/)).toBeVisible({ timeout: 10_000 });
  await page.getByRole('button', { name: 'Good values' }).click(); await step(page, 1200);
  await expect(page.getByText('The loop is calm')).toBeVisible({ timeout: 10_000 });
});

test('a test change reaches every receiver, and waits when the link is cut', async ({ page }) => {
  await page.goto('/it?fresh&hour=9'); await ready(page);
  await page.getByRole('button', { name: 'Send a test change' }).click(); await step(page, 20);
  await expect(page.getByText(/^waits for/)).toHaveCount(0);
  await page.locator('li').filter({ hasText: 'Database link fails' }).getByRole('button').first().click(); await step(page, 5);
  await page.getByRole('button', { name: 'Send a test change' }).click(); await step(page, 30);
  await expect(page.getByText(/waits for \d+ s/).first()).toBeVisible({ timeout: 10_000 });
});

test('the student answers a door call from the picture to the patrol', async ({ page }) => {
  await page.goto('/security?fresh&hour=10'); await ready(page);
  await page.getByText('Operators work by themselves').click();
  await page.locator('li').filter({ hasText: 'Door opens without a card' }).getByRole('button').first().click(); await step(page, 5);
  await page.getByRole('button', { name: 'Look at the camera' }).first().click();
  await page.getByRole('button', { name: 'Send a patrol' }).first().click();
  await expect(page.getByText(/is on the way/).first()).toBeVisible({ timeout: 10_000 });
  await step(page, 900);
  await expect(page.getByText('No open call.')).toBeVisible({ timeout: 10_000 });
});

test('stopping an escalator shows the detour', async ({ page }) => {
  await page.goto('/lifts?fresh&hour=9'); await ready(page);
  await expect(page.getByText('Everybody can use the normal way.')).toBeVisible();
  await page.locator('tr').filter({ hasText: 'Escalator 5' }).getByRole('button', { name: 'Stop', exact: true }).click(); await step(page, 5);
  await expect(page.getByText('Arrivals of pier A use the lift.')).toBeVisible({ timeout: 10_000 });
});
