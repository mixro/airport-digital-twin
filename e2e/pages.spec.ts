import { expect, test } from '@playwright/test';

const PATHS = ['/', '/3d', '/flights', '/alarms', '/trends', '/traffic', '/agl', '/navaids', '/stands', '/fuel', '/rescue', '/pax', '/baggage', '/security', '/lifts', '/cargo', '/electrical', '/hvac', '/water', '/fire', '/it', '/energy', '/learn', '/sim', '/assets', '/reports', '/admin'];

for (const width of [390, 768, 1440]) {
  test(`every page opens at ${width} px without errors, sideways scroll or empty space`, async ({ page }) => {
    test.setTimeout(240_000);
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    for (const path of PATHS) {
      await page.goto(`${path}?fresh`);
      await expect(page.getByTestId('clock')).toBeVisible({ timeout: 30_000 });
      if (path !== '/3d') await expect(page.locator('h1')).toBeVisible();
      const r = await page.evaluate(() => {
        const m = document.querySelector('main')!, f = m.querySelector('footer');
        return { side: Math.max(document.documentElement.scrollWidth - innerWidth, m.scrollWidth - m.clientWidth), below: f ? m.scrollHeight - (f.getBoundingClientRect().bottom - m.getBoundingClientRect().top + m.scrollTop) : 0 };
      });
      expect(r.side, `${path} sideways`).toBeLessThanOrEqual(0);
      expect(r.below, `${path} empty space`).toBeLessThanOrEqual(1);
      expect(errors, path).toEqual([]);
    }
  });
}

test('the clock runs at ×100 and pauses', async ({ page }) => {
  await page.goto('/?fresh');
  const clock = page.getByTestId('clock');
  await expect(clock).toBeVisible();
  const read = async () => Number(await clock.getAttribute('data-t'));
  await page.getByRole('button', { name: /Simulation speed/ }).click();
  await page.getByRole('button', { name: '×100', exact: true }).last().click();
  const a = await read(); await page.waitForTimeout(4000); const b = await read();
  expect(b - a).toBeGreaterThan(320); expect(b - a).toBeLessThan(480);
  await page.getByRole('button', { name: 'Pause' }).last().click();
  await page.waitForTimeout(300);
  const c = await read(); await page.waitForTimeout(800);
  expect(await read()).toBe(c);
});
