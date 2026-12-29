import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

/** Every page against the automatic checks for WCAG 2.2 A and AA, in the dark and in the light theme. */
const PATHS = ['/', '/3d', '/flights', '/alarms', '/trends', '/traffic', '/agl', '/navaids', '/stands', '/fuel', '/rescue', '/pax', '/baggage', '/security', '/lifts', '/cargo', '/electrical', '/hvac', '/water', '/fire', '/it', '/energy', '/learn', '/learn?tab=faults', '/learn?tab=glossary', '/learn?tab=teacher', '/sim', '/assets', '/reports', '/admin'];
for (const theme of ['dark', 'light']) test(`every page passes the accessibility checks in the ${theme} theme`, async ({ page }) => {
  test.setTimeout(300_000); const bad: string[] = [];
  await page.addInitScript((t) => localStorage.setItem('mr0-prefs', JSON.stringify({ state: { theme: t, quality: 'low' }, version: 0 })), theme);
  for (const path of PATHS) {
    await page.goto(`${path}${path.includes('?') ? '&' : '?'}fresh&hour=9`); await expect(page.getByTestId('clock')).toBeVisible({ timeout: 60_000 }); await page.waitForTimeout(400);
    // Axe cannot read the text in our diagrams, so the names of diagram parts are checked below.
    const r = await new AxeBuilder({ page }).disableRules(['label-content-name-mismatch']).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    const names = await page.evaluate(() => [...document.querySelectorAll('[data-pick]')].filter((g) => { const n = g.getAttribute('aria-label') ?? ''; return !n || [...g.querySelectorAll('text')].some((x) => !n.includes((x.textContent ?? '').trim())); }).map((g) => g.getAttribute('data-pick'))); if (names.length) bad.push(`${path} names ${names.join(' ')}`);
    for (const v of r.violations) bad.push(`${path} ${v.id} ×${v.nodes.length}: ${v.nodes.slice(0, 2).map((n) => `${n.target.join(' ')} ${n.failureSummary?.split('\n')[1]?.trim() ?? ''}`).join(' | ')}`);
  }
  expect(bad).toEqual([]);
});
