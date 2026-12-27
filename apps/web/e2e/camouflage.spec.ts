import { existsSync } from 'node:fs';
import type { Page } from '@playwright/test';
import type { Project } from '@wingpainter/engine';
import { expect, kept, openEditor, painted, pixelsOf, PLAIN, test } from './site';

const layer = (page: Page, name: string) => page.getByRole('listitem').filter({ hasText: name });
/** Puts a value in a slider or a colour, as dragging does. */
const put = (page: Page, label: string, value: string) =>
  page.getByLabel(label, { exact: true }).evaluate((input: HTMLInputElement, value) => {
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);
const topOf = async (page: Page) => {
  await page.getByRole('button', { name: 'Views' }).click();
  await page.waitForTimeout(400);
  return pixelsOf(page.getByRole('application', { name: /top view/ }));
};

test('AC-003-3 hiding the camouflage shows the base', async ({ page }) => {
  await openEditor(page);
  await layer(page, 'Base').getByRole('button', { name: /^Base/ }).click();
  await put(page, 'Your own color', '#0000ff');
  const isBlue = (r: number, g: number, b: number) => b > 120 && r < 40 && g < 40;
  expect((await topOf(page)).where(isBlue).count).toBe(0);
  await page.getByRole('button', { name: 'Hide Camouflage' }).click();
  await expect.poll(async () => (await topOf(page)).where(isBlue).count).toBeGreaterThan(3000);
  await page.getByRole('button', { name: 'Show Camouflage' }).click();
  await expect.poll(async () => (await topOf(page)).where(isBlue).count).toBe(0);
});

test('schemes, patterns, variation and colours', async ({ page }) => {
  await openEditor(page);
  await expect(page.getByRole('button', { name: 'Tactical' })).toHaveAttribute('aria-pressed', 'true');
  const variation = page.getByLabel('Variation');
  await expect(variation).toHaveValue('1482');
  await page.locator('body').press('r');
  await expect(variation).not.toHaveValue('1482');
  await variation.fill('123');
  /* Writing in a field is not a shortcut. */
  await variation.press('r');
  await expect(variation).toHaveValue('123');
  await page.getByRole('button', { name: 'Tiger' }).click();
  await expect(page.getByLabel(/^Color \d$/)).toHaveCount(2);
  await page.getByRole('button', { name: 'Woodland' }).click();
  await expect(variation).toHaveValue('123');

  await put(page, 'Color 2', '#ff0000');
  await expect(page.getByRole('button', { name: 'Tactical' })).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(async () => (await topOf(page)).where((r, g, b) => r > 120 && g < 40 && b < 40).count).toBeGreaterThan(200);
  await page.getByRole('button', { name: 'Reset', exact: true }).click();
  await expect(page.getByLabel('Color 2', { exact: true })).toHaveValue('#66724f');
  await expect(page.getByRole('button', { name: 'Reset', exact: true })).toBeDisabled();

  await page.getByRole('button', { name: 'Western' }).click();
  await page.getByRole('button', { name: 'Adversary' }).click();
  await expect(page.getByRole('button', { name: 'Two-tone', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByLabel('Size', { exact: true })).toHaveValue('90');

  /* All of it is there the next time. */
  await expect(page.getByText('Saved in this browser')).toBeVisible();
  await page.waitForTimeout(600);
  expect((await kept(page)).skins).toHaveLength(1);
  await page.reload();
  await painted(page);
  await expect(page.getByLabel('Size', { exact: true })).toHaveValue('90');
});

test('the underside shows only the settings its edge has', async ({ page }) => {
  await openEditor(page);
  await layer(page, 'Base').getByRole('button', { name: /^Base/ }).click();
  const settings = page.getByRole('region', { name: 'Layer settings' });
  const sliders = () => settings.getByRole('slider').evaluateAll((all) => all.map((s) => s.previousElementSibling?.textContent));
  await settings.getByRole('button', { name: 'Straight' }).click();
  await expect.poll(sliders).toEqual(['Height', 'Soft edge']);
  await settings.getByRole('button', { name: 'Curved' }).click();
  await expect.poll(sliders).toEqual(['Height', 'Depth', 'Soft edge']);
  await expect(settings.getByLabel('Variation')).toHaveCount(0);
  await settings.getByRole('button', { name: 'Ragged' }).click();
  await expect.poll(sliders).toEqual(['Height', 'Depth', 'Length', 'Soft edge']);
  await expect(settings.getByLabel('Variation')).toBeVisible();
  await settings.getByRole('button', { name: 'Reset' }).click();
  await expect(settings.getByRole('button', { name: 'Wavy' })).toHaveAttribute('aria-pressed', 'true');
  await settings.getByLabel('Underside in its own color').uncheck();
  await expect.poll(sliders).toEqual([]);
});

test('layers move with the arrows and by dragging', async ({ page }) => {
  await openEditor(page);
  const names = () => page.getByRole('listitem').locator('strong').allTextContents();
  await expect.poll(names).toEqual(['Weathering', 'Images, text', 'Numbers', 'Camouflage', 'Base']);
  await expect(page.getByRole('button', { name: 'Move Camouflage down' })).toBeDisabled();
  await page.getByRole('button', { name: 'Move Camouflage up' }).click();
  await expect.poll(names).toEqual(['Weathering', 'Images, text', 'Camouflage', 'Numbers', 'Base']);
  await layer(page, 'Weathering').dragTo(layer(page, 'Numbers'), { targetPosition: { x: 40, y: 30 } });
  await expect.poll(names).toEqual(['Images, text', 'Camouflage', 'Numbers', 'Weathering', 'Base']);
  await layer(page, 'Images, text').dragTo(layer(page, 'Base'), { targetPosition: { x: 40, y: 30 } });
  await expect.poll(names).toEqual(['Images, text', 'Camouflage', 'Numbers', 'Weathering', 'Base']);
  await expect(page.getByRole('button', { name: 'Hide Base' })).toHaveCount(0);
});

test('AC-003-6 AC-031-4 a colour shows in 100 ms; pattern, seed, size and a surprise in 400 ms', async ({ page, context }) => {
  test.skip(!existsSync('public/platforms/su-25'), 'public/platforms is not in the public repository. See docs/legal.md.');
  test.skip(!!process.env['CI'], 'A shared machine says nothing about speed.');
  test.slow();
  await context.unrouteAll();
  await page.addInitScript(() => {
    const shown: number[] = [];
    Object.assign(window, { shown });
    /* The picture has reached the graphics card. */
    for (const name of ['texSubImage2D', 'texImage2D'] as const) {
      const send = WebGL2RenderingContext.prototype[name] as (...args: unknown[]) => void;
      WebGL2RenderingContext.prototype[name] = function (this: WebGL2RenderingContext, ...args: unknown[]) {
        send.apply(this, args);
        if (args.some((a) => a instanceof Uint8Array || a instanceof Uint8ClampedArray)) shown.push(performance.now());
      } as never;
    }
  });
  await openEditor(page, 'su-25');
  const time = async (label: string, values: readonly string[]) => {
    const times: number[] = [];
    for (const value of values) {
      /* The full sheet comes half a second later, and takes its time. */
      await page.waitForTimeout(6000);
      times.push(
        await page.getByLabel(label, { exact: true }).or(page.getByRole('button', { name: label, exact: true })).evaluate(async (input: HTMLInputElement | HTMLButtonElement, value) => {
          const { shown } = window as unknown as { shown: number[] };
          shown.length = 0;
          const start = performance.now();
          if (input instanceof HTMLButtonElement) input.click();
          else {
            input.value = value;
            input.dispatchEvent(new Event('input', { bubbles: true }));
          }
          while (!shown.length) await new Promise((resolve) => setTimeout(resolve, 2));
          return shown[0] - start;
        }, value),
      );
    }
    times.sort((a, b) => a - b);
    console.log(`${label}: ${times.map((t) => t.toFixed(0)).join(', ')} ms`);
    return times[times.length >> 1];
  };
  expect(await time('Color 1', ['#ff0000', '#00ff00', '#0000ff'])).toBeLessThan(100);
  expect(await time('Variation', ['11', '12', '13'])).toBeLessThan(400);
  expect(await time('Size', ['90', '120', '180'])).toBeLessThan(400);
  /* AC-031-4: a button, which has no value. */
  expect(await time('Surprise me', ['', '', ''])).toBeLessThan(400);
});

test('AC-031-1 AC-031-3 each surprise is another one, and one undo brings back what there was', async ({ page }) => {
  await openEditor(page);
  await page.getByRole('group', { name: 'Where' }).getByRole('checkbox', { name: 'Tail' }).click();
  const button = page.getByRole('button', { name: 'Surprise me' });
  const project = async () => {
    await page.waitForTimeout(600);
    return page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((resolve) => {
        const request = indexedDB.open('wingpainter');
        request.onsuccess = () => resolve(request.result);
      });
      const rows = await new Promise<{ project: Project }[]>((resolve) => {
        const request = db.transaction('skins').objectStore('skins').getAll();
        request.onsuccess = () => resolve(request.result as { project: Project }[]);
      });
      db.close();
      return rows[0].project;
    });
  };
  const of = (from: Project, kind: string) => from.layers.find((l) => l.kind === kind);
  const all = [await project()];
  /* As fast as a hand can. Each press is a step of its own. */
  await button.click({ clickCount: 2, delay: 20 });
  await button.click();
  await expect(page.getByRole('button', { name: 'Undo' })).toBeEnabled();
  all.push(await project());
  const [before, after] = all;
  expect(of(after, 'camouflage')).not.toEqual(of(before, 'camouflage'));
  expect(of(after, 'numbers')).toEqual(of(before, 'numbers'));
  expect(of(after, 'camouflage')).toMatchObject({ area: (of(before, 'camouflage') as { area: unknown }).area });
  for (let n = 0; n < 2; n++) {
    await page.getByRole('button', { name: 'Undo' }).click();
    expect(await project()).not.toEqual(before);
  }
  await page.getByRole('button', { name: 'Undo' }).click();
  expect(await project()).toEqual(before);
  expect(before).not.toEqual(after);
});

test('dragging a slider keeps showing pictures', async ({ page }) => {
  await openEditor(page);
  await page.waitForTimeout(1500);
  await page.getByRole('button', { name: 'Texture', exact: true }).click();
  await page.waitForTimeout(400);
  const view = page.getByRole('application');
  const before = await view.screenshot(PLAIN);
  await page.evaluate(() => {
    const slider = [...document.querySelectorAll<HTMLInputElement>('input[type=range]')][0];
    const timer = setInterval(() => {
      slider.value = String(40 + Math.floor((performance.now() / 5) % 200));
      slider.dispatchEvent(new Event('input', { bubbles: true }));
    }, 8);
    Object.assign(window, { stop: () => clearInterval(timer) });
  });
  /* The slider never rests meanwhile. A slow computer shows fewer pictures, but it shows them. */
  await expect.poll(async () => Buffer.compare(before, await view.screenshot(PLAIN)), { timeout: 10_000 }).not.toBe(0);
  await page.evaluate(() => (window as unknown as { stop: () => void }).stop());
});
