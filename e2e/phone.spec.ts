import { expect, test } from '@playwright/test';

const PAGES = ['/', '/flights', '/alarms', '/trends', '/traffic', '/agl', '/navaids', '/stands', '/fuel', '/rescue', '/pax', '/baggage', '/security', '/lifts', '/cargo', '/electrical', '/hvac', '/water', '/fire', '/it', '/energy', '/learn', '/learn?tab=lessons', '/learn?tab=faults', '/learn?tab=quiz', '/learn?tab=glossary', '/learn?tab=teacher', '/sim', '/assets', '/reports', '/admin'];
test.use({ isMobile: true, hasTouch: true });

for (const [width, height] of [[320, 600], [360, 740], [430, 932], [844, 390]] as const) {
  test(`every page fits a phone of ${width} × ${height}`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width, height });
    const bad: string[] = [];
    for (const [i, path] of PAGES.entries()) {
      if (!i) await page.goto('/?fresh&hour=9');
      // Moving inside the app is much faster than loading it again for each page.
      else await page.evaluate((p) => { history.pushState({}, '', p); dispatchEvent(new PopStateEvent('popstate')); }, path);
      await page.locator('main h1').waitFor(); await page.waitForTimeout(400);
      if (path === '/water') await expect(page.locator('main h1')).toHaveText('Water and drainage');
      const found = await page.evaluate(() => {
        const out: string[] = [], main = document.querySelector('main')!, name = (e: Element) => (e.getAttribute('aria-label') ?? e.textContent ?? '').slice(0, 30), seen = (e: Element) => e.getClientRects().length > 0;
        if (document.documentElement.scrollWidth > innerWidth || main.scrollWidth > main.clientWidth) out.push('the page moves sideways');
        for (const b of document.querySelectorAll<HTMLElement>('main .btn, main select, main input:not([type=checkbox]):not([type=radio]):not([type=file])')) if (seen(b)) {
          const r = b.getBoundingClientRect();
          if (r.height < 37) out.push(`small: ${name(b)} ${Math.round(r.height)}`);
          if (b.matches('.btn') && b.scrollWidth > b.clientWidth + 1) out.push(`cut text: ${name(b)}`);
          if (!b.closest('.overflow-auto, .overflow-x-auto, .swipe') && (r.right > innerWidth || r.left < 0)) out.push(`outside: ${name(b)}`);
        }
        if (innerWidth < 640) for (const x of document.querySelectorAll<HTMLElement>('table.cards')) if (seen(x)) {
          if (x.scrollWidth > x.parentElement!.clientWidth + 1) out.push(`wide cards: ${name(x)}`);
          for (const row of x.querySelectorAll('tbody tr')) { const c = [...row.children].filter(seen).map((e) => e.getBoundingClientRect()); if (c.some((a, k) => c.slice(k + 1).some((b) => a.right > b.left + 1 && b.right > a.left + 1 && a.bottom > b.top + 1 && b.bottom > a.top + 1))) { out.push(`cells overlap: ${name(row)}`); break; } }
        }
        return out;
      });
      if (found.length) bad.push(`${path}: ${[...new Set(found)].slice(0, 6).join(' | ')}`);
    }
    expect(bad).toEqual([]);
  });
}

test('a diagram on a phone is readable, moves with the finger and shows the chosen part', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/electrical?fresh');
  const box = page.getByRole('group', { name: 'Single-line diagram' }).last();
  await box.waitFor();
  const size = await box.evaluate((e) => ({ view: e.clientWidth, all: e.scrollWidth }));
  expect(size.all).toBeGreaterThan(size.view * 2);
  await page.getByRole('button', { name: 'Fit' }).click();
  await expect.poll(() => box.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(1);
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await expect.poll(() => box.evaluate((e) => e.scrollWidth / e.clientWidth)).toBeGreaterThan(1.3);
  await box.locator('[data-pick="Q-F1"]').click();
  await expect(page.getByRole('heading', { name: 'Breaker Q-F1' })).toBeInViewport();
  await page.getByRole('button', { name: 'Full view' }).click();
  await expect(page.getByRole('dialog', { name: 'Single-line diagram' })).toBeVisible();
  await page.getByRole('button', { name: 'Leave full view' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});
