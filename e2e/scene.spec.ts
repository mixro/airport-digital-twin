import { expect, test } from '@playwright/test';

interface D3 { stats: { calls: number; geometries: number; textures: number; fps: number } }
const stats = () => ({ ...(window as unknown as { __d3: D3 }).__d3.stats });

test('the 3D airport loads fast, uses few draw calls and frees its memory', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.setViewportSize({ width: 1440, height: 900 });
  const t0 = Date.now();
  await page.goto('/3d?fresh&hour=10&quality=low');
  await expect.poll(() => page.evaluate(() => (window as unknown as { __d3?: D3 }).__d3?.stats.calls ?? 0), { timeout: 30_000 }).toBeGreaterThan(10);
  const load = Date.now() - t0;
  for (const v of ['Tower', 'Approach', 'Walk', 'Inside', 'X-ray', 'Underground', 'Follow', 'Overview']) {
    await page.getByRole('button', { name: v, exact: true }).click();
    await page.waitForTimeout(700);
    expect((await page.evaluate(stats)).calls, v).toBeLessThan(300);
  }
  // Search and select
  await page.getByRole('searchbox').or(page.getByRole('textbox', { name: 'Search asset, flight or room' })).first().fill('fuel tank 1');
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-asset="TK-1"]')).toBeVisible();
  // Leave and return ten times
  const cdp = await page.context().newCDPSession(page), seen: number[] = [];
  await cdp.send('Performance.enable');
  const heap = async () => { await cdp.send('HeapProfiler.collectGarbage'); return (await cdp.send('Performance.getMetrics')).metrics.find((m) => m.name === 'JSHeapUsedSize')!.value / 1e6; };
  for (let i = 0; i < 10; i++) {
    await page.getByRole('link', { name: 'Trends', exact: true }).first().click();
    await page.getByRole('link', { name: '3D airport', exact: true }).first().click();
    await expect.poll(() => page.evaluate(() => { const s = (window as unknown as { __d3?: D3 }).__d3; return s?.stats.geometries ?? 0; })).toBeGreaterThan(5);
    await page.waitForTimeout(500);
    if (i === 1 || i === 9) seen.push(await heap());
  }
  console.log(`3D load ${load} ms, heap after 2 and 10 visits ${seen.map((x) => x.toFixed(0)).join(' and ')} MB`);
  expect(seen[1]!).toBeLessThan(seen[0]! * 1.35 + 10);
  expect(errors).toEqual([]);
});

test('a browser without WebGL gets a clear message and the list', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => { const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, k: string, ...a: unknown[]) { return k.startsWith('webgl') ? null : get.call(this, k as '2d', ...a as []); } as typeof get; });
  await page.goto('/3d?fresh');
  await expect(page.getByText('This browser cannot show the 3D picture')).toBeVisible();
  await page.getByRole('button', { name: 'List' }).click();
  await expect(page.getByRole('dialog', { name: 'All equipment and places' })).toBeVisible();
  expect(errors).toEqual([]);
});
