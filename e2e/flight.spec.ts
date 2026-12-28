import { expect, test, type Page } from '@playwright/test';

interface F { id: string; st: string; arrNo: string; depNo: string; cargo: boolean; type: string }
interface Twin { control(c: object): Promise<boolean>; snap: { t: number; mods: { traffic: { flights: Record<string, F> } } } }
declare const __twin: Twin;
const ready = async (page: Page) => { await expect(page.getByTestId('clock')).toBeVisible({ timeout: 30_000 }); await page.evaluate(() => __twin.control({ op: 'speed', speed: 0 })); };
/** Runs the paused twin until a flight has one of the states. */
const until = (page: Page, id: string, states: string[], step = 10) => page.evaluate(async ([id, states, step]) => {
  for (let i = 0; i < 1500; i++) {
    const f = __twin.snap.mods.traffic.flights[id];
    if (!f || states.includes(f.st)) return f?.st ?? 'gone';
    const t = __twin.snap.t; await __twin.control({ op: 'step', seconds: step });
    for (let k = 0; k < 100 && __twin.snap.t === t; k++) await new Promise((r) => setTimeout(r, 5));
  }
  return 'timeout';
}, [id, states, step] as const);

test('one flight from the final approach to the departure', async ({ page }) => {
  test.setTimeout(150_000);
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('/flights?fresh&hour=9'); await ready(page);
  const id = await page.evaluate(() => Object.values(__twin.snap.mods.traffic.flights).filter((f) => f.st === 'inbound' && !f.cargo && f.type === 'N180')[0]!.id);
  await page.locator(`[data-flight="${id}"] button`).click();
  const panel = page.locator('section', { has: page.getByRole('link', { name: 'Follow in 3D' }) }).first();
  for (const [st, text] of [['final', 'Final approach'], ['landed', 'Landed'], ['taxiin', 'Taxi in'], ['onstand', 'On stand'], ['boarding', 'Boarding'], ['pushback', 'Pushback'], ['taxiout', 'Taxi out'], ['takeoff', 'Take-off']] as const) {
    expect(await until(page, id, [st], st === 'landed' ? 4 : 10), st).toBe(st);
    await expect(panel.getByText(text, { exact: true }).first()).toBeVisible();
    if (st === 'boarding') await expect(panel.getByText('critical path')).toBeVisible();
    if (st === 'taxiin') {
      await panel.getByRole('link', { name: 'Follow in 3D' }).click();
      await expect(page.getByRole('button', { name: 'Follow', exact: true })).toHaveAttribute('aria-pressed', 'true', { timeout: 30_000 });
      await page.waitForFunction((x) => (window as unknown as { __d3?: { world: { item(i: string): unknown } } }).__d3?.world.item(x), id, { timeout: 30_000 });
      await page.goBack();
    }
  }
  await expect(page.getByRole('table').last().getByText('Take-off', { exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test('the lesson about the runway works from start to finish', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/learn?tab=lessons&fresh&hour=8'); await ready(page);
  await page.getByRole('button', { name: 'Start', exact: true }).first().click();
  const box = page.getByRole('complementary', { name: 'Lesson' }), next = () => box.getByRole('button', { name: 'Next' }).click(), show = () => box.getByRole('button', { name: 'Show me the place' }).click();
  await next(); await show(); await expect(box).toHaveAttribute('data-done', 'true', { timeout: 20_000 }); await next();
  await page.getByRole('link', { name: 'Flights' }).first().click(); await page.locator('[data-flight] button').first().click(); await next();
  await box.getByRole('button', { name: /heavier|slower/ }).click(); await expect(box.getByText('Not this one')).toBeVisible();
  await box.getByRole('button', { name: /vortices/ }).click(); await next();
  await box.getByRole('button', { name: /wait in the air/ }).click(); await next();
  await show(); await page.getByRole('button', { name: 'Close the runway' }).click(); await next();
  await page.evaluate(() => __twin.control({ op: 'step', seconds: 900 }));
  await expect(box.getByText('Your prediction was right.')).toBeVisible({ timeout: 20_000 }); await next();
  await page.locator('[data-strip]').getByRole('button', { name: 'Why?' }).first().click(); await expect(page.getByRole('dialog')).toContainText('First cause'); await page.getByRole('button', { name: 'Close', exact: true }).click(); await next();
  await page.getByRole('button', { name: 'Open the runway' }).click(); await next();
  await box.getByRole('button', { name: 'Finish' }).click();
  await expect(page.getByText('Completed')).toBeVisible();
});
