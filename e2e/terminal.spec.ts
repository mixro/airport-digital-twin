import { expect, test, type Page } from '@playwright/test';

const ready = async (page: Page) => expect(page.getByTestId('clock')).toBeVisible({ timeout: 30_000 });

test('a jam in the sorter can be made, diverted and cleared in the safe order', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto('/baggage?fresh&hour=9'); await ready(page);
  await page.getByText(/^bag jam$/i).locator('..').getByRole('button', { name: 'Start' }).click();
  await expect(page.locator('section').filter({ hasText: 'Safe order for a jam' }).getByText('Jam', { exact: true }).first()).toBeVisible({ timeout: 10_000 });
  await page.getByRole('button', { name: 'Only line 2' }).click();
  await expect(page.getByRole('button', { name: 'Only line 2' })).toHaveAttribute('aria-pressed', 'true');
  const step = (n: string) => page.getByRole('button', { name: new RegExp(`^${n}\\.`) });
  await step('2').click(); await expect(step('2')).not.toHaveClass(/btn-on/); // refused: the belt must stop first
  await step('1').click(); await expect(step('1')).toHaveClass(/btn-on/);
  await step('2').click(); await expect(step('2')).toHaveClass(/btn-on/);
  await step('3').click();
  await page.evaluate(() => (globalThis as unknown as { __twin: { control(c: object): Promise<unknown> } }).__twin.control({ op: 'speed', speed: 30 }));
  await expect(step('3')).toHaveClass(/btn-on/, { timeout: 20_000 });
  await step('4').click(); await expect(step('4')).toHaveClass(/btn-on/);
  await step('5').click(); await expect(step('5')).toHaveClass(/btn-on/, { timeout: 15_000 });
});

test('a passenger can be chosen in 3D and followed to the flight', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/3d?fresh&hour=11&vp=security&quality=low'); await ready(page);
  const canvas = page.locator('canvas').first(); await expect(canvas).toBeVisible({ timeout: 30_000 }); await page.waitForTimeout(4000);
  const b = (await canvas.boundingBox())!, title = page.getByRole('heading', { name: 'Passenger', exact: true });
  for (let i = 0; i < 40 && !(await title.isVisible()); i++) { await page.mouse.click(b.x + b.width * (0.3 + (i % 8) * 0.06), b.y + b.height * (0.42 + Math.floor(i / 8) * 0.07)); await page.waitForTimeout(250); }
  await expect(title).toBeVisible(); await expect(page.getByText('Waited so far')).toBeVisible();
});
