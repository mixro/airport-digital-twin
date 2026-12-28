import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

const open = async (page: Page, path: string) => { await page.goto(path); await expect(page.getByTestId('clock')).toBeVisible({ timeout: 60_000 }); };
const learned = (page: Page) => page.evaluate(() => (JSON.parse(localStorage.getItem('mr0-learn') ?? '{}') as { state: Record<string, Record<string, { best: number }>> }).state);

test('a student takes a call, finds the hidden fault and repairs it in the safe order', async ({ page }) => {
  await open(page, '/learn?tab=faults&fresh&hour=9'); await page.locator('[data-fault="unread"]').click();
  const p = page.locator('[data-ex="unread"]'); await expect(p).toHaveAttribute('data-ready', 'true', { timeout: 90_000 });
  expect(await page.evaluate(() => (globalThis as unknown as { __twin: { snap: { hiddenFaults: number; faults: unknown[] } } }).__twin.snap.hiddenFaults)).toBe(1);
  await page.goto('/alarms'); await expect(p).toBeVisible({ timeout: 60_000 }); // the exercise is still there after a reload
  const why = page.getByRole('button', { name: 'Why?' }).first(); if (await why.count()) await expect(why).toBeDisabled();
  await p.getByRole('button', { name: /hint/ }).click(); await expect(p.getByText('Hint 1:')).toBeVisible();
  await p.locator('[data-q="where"] select').selectOption('BHS-1'); await p.locator('[data-q="what"] select').selectOption('reader_dirty'); await p.locator('[data-v="r"]').click();
  await p.getByRole('button', { name: 'Send the answer' }).click(); await expect(p).toHaveAttribute('data-marks', '90');
  await p.getByRole('button', { name: 'Back to the exercises' }).click(); await expect(page.getByText('Best: 90 of 100')).toBeVisible();
  await page.locator('[data-tab="repair"]').click(); await page.getByRole('button', { name: 'Start', exact: true }).first().click();
  await page.locator('[data-k="4"]').click(); await expect(page.getByText('Not yet.')).toBeVisible(); for (const k of [1, 2, 3, 4, 5, 6]) await page.locator(`[data-k="${k}"]`).click();
  await expect(page.getByText('All six steps are in the right order.')).toBeVisible();
});
test('an exercise code starts the same hidden fault, and a wrong code is refused', async ({ page }) => {
  await open(page, '/learn?tab=teacher&fresh&hour=9'); await page.getByLabel('Minutes until the call').fill('2'); const code = await page.locator('[data-code]').innerText();
  const box = page.locator('input[name="code"]'); await box.fill('abc.12'); await box.press('Enter'); await expect(page.getByRole('alert')).toContainText('not right');
  await box.fill(code); await box.press('Enter'); const p = page.locator('[data-ex="code"]'); await expect(p).toHaveAttribute('data-ready', 'true', { timeout: 60_000 });
  await p.locator('[data-q="where"] select').selectOption('SRT-1'); await p.locator('[data-q="what"] select').selectOption('bag_jam'); await p.getByRole('button', { name: 'Send the answer' }).click(); await expect(p).toHaveAttribute('data-marks', '100');
});
test('quiz, journey, glossary and the result file work together', async ({ page }) => {
  await open(page, '/learn?tab=quiz&fresh&hour=9'); await page.locator('[data-quiz="fuel"]').click();
  for (let i = 0; i < 6; i++) { await page.locator(`[data-a="${i === 0 ? 'x' : 'r'}"]`).click(); await page.getByRole('button', { name: i === 5 ? 'See the result' : 'Next question' }).click(); }
  await expect(page.getByText('5 of 6 right')).toBeVisible(); expect((await learned(page)).quiz!.fuel!.best).toBe(5); expect((await learned(page)).wrong).toHaveLength(1);
  await page.locator('[data-tab="journeys"]').click(); await page.getByRole('button', { name: 'Start the journey' }).nth(3).click(); await expect(page).toHaveURL(/3d\?asset=BAY-1/);
  const j = page.locator('[data-stop]'); await j.getByRole('button', { name: 'Next stop' }).click(); await expect(page).toHaveURL(/TK-1/); await expect(j).toHaveAttribute('data-stop', '1');
  await j.getByRole('button', { name: 'Next stop' }).click(); for (let k = 0; k < 2; k++) await j.getByRole('button', { name: 'Next stop' }).click(); await j.locator('[data-term]').first().click(); await expect(page.locator('[data-gloss]')).toBeVisible(); await page.keyboard.press('Escape'); await expect(page.locator('[data-gloss]')).toHaveCount(0);
  for (let k = 0; k < 2; k++) await j.getByRole('button', { name: 'Next stop' }).click(); await j.getByRole('button', { name: 'Finish' }).click(); await page.locator('[data-tab="start"]').click(); await page.locator('input[name="student"]').fill('Neema');
  const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save my results' }).click()]); const file = await d.path(); expect(JSON.parse(readFileSync(file, 'utf8'))).toMatchObject({ app: 'mr0-results', name: 'Neema', quiz: { fuel: { best: 5 } } });
  await page.locator('[data-tab="teacher"]').click(); await page.locator('input[type="file"]').setInputFiles([{ name: 'a.json', mimeType: 'application/json', buffer: readFileSync(file) }, { name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{}') }]);
  await expect(page.locator('[data-class="1"]')).toContainText('Neema'); await expect(page.getByText('bad.json: not a result file')).toBeVisible();
  const [c] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save as CSV' }).click()]); expect(readFileSync(await c.path(), 'utf8')).toContain('Neema');
});
test('a shift gives messages, a score and a result', async ({ page }) => {
  test.setTimeout(240_000);
  await open(page, '/learn?tab=shifts&fresh&hour=9'); await page.locator('[data-shift="ground"]').click(); await expect(page.locator('[data-run="ground"]')).toBeVisible({ timeout: 30_000 });
  const ctl = (o: object) => page.evaluate((x) => (globalThis as unknown as { __twin: { control(c: object): Promise<unknown> } }).__twin.control(x), o); await ctl({ op: 'step', seconds: 660 });
  const m = page.locator('[data-msg="0"]'); await m.locator('[data-o="0"]').click(); await expect(m.getByText('Good answer.')).toBeVisible(); await m.getByRole('button', { name: 'Close' }).click(); await expect(m).toHaveCount(0);
  await ctl({ op: 'speed', speed: 0 }); for (let i = 0; i < 9; i++) await ctl({ op: 'step', seconds: 600 });
  await expect(page.locator('[data-score]')).toBeVisible({ timeout: 150_000 }); const s = Number(await page.locator('[data-score]').getAttribute('data-score')); expect(s).toBeGreaterThan(0); expect(s).toBeLessThan(60);
  await expect.poll(async () => (await learned(page)).shifts!.ground?.best).toBe(s);
});
