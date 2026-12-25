import { readFile } from 'node:fs/promises';
import type { Locator, Page } from '@playwright/test';
import type { DrawnShape, PaintLayer, PathStroke, Project, ShapeStroke, SignShape, Stroke } from '@wingpainter/engine';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { SIDE, texelAt } from '../../../packages/engine/test/support/toy';
import { expect, openEditor, painted, pixelsOf, test } from './site';

const MAGENTA = '#ff00ff';
const magenta = (r: number, g: number, b: number) => r > 110 && b > 110 && g < 90;
const settings = (page: Page) => page.getByRole('region', { name: 'Layer settings' });
const button = (page: Page, name: string) => settings(page).getByRole('button', { name, exact: true });
const mode = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
const view = (page: Page, name: RegExp) => page.getByRole('application', { name });
const ink = async (on: Locator) => (await pixelsOf(on)).where(magenta).count;
const inked = (on: Locator) => expect.poll(() => ink(on));

/** An empty paint layer over a plain aircraft, with a colour that nothing else has. */
const start = async (page: Page) => {
  await openEditor(page);
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByRole('button', { name: 'Paint layer', exact: true }).click();
  await button(page, 'Hide camouflage').click();
  await settings(page).getByLabel('Color', { exact: true }).fill(MAGENTA);
};
const enlarge = async (page: Page, name: string) => {
  await mode(page, 'Views');
  await page.getByRole('button', { name: `Enlarge the ${name} view` }).click();
  await page.waitForTimeout(300);
};
const pointsOf = async (on: Locator) => {
  const box = (await on.boundingBox())!;
  return (x: number, y: number) => [box.x + box.width * x, box.y + box.height * y] as const;
};
const drag = async (on: Locator, from: readonly [number, number], to: readonly [number, number]) => {
  const at = await pointsOf(on);
  const { mouse } = on.page();
  await mouse.move(...at(...from));
  await mouse.down();
  await mouse.move(...at(...to), { steps: 8 });
  await mouse.up();
};
const fileOf = async (page: Page, keys: string) => {
  const saved = page.waitForEvent('download');
  await page.keyboard.press(keys);
  return unzipSync(await readFile(await (await saved).path()));
};
const strokesIn = async <T extends Stroke = DrawnShape>(page: Page) => {
  const project = JSON.parse(strFromU8((await fileOf(page, 'Control+s'))['project.json'])) as Project;
  return project.layers.find((l): l is PaintLayer => l.kind === 'paint')!.strokes as readonly T[];
};

test('AC-013-1 from an empty layer, painted wing tips take two clicks', async ({ page }) => {
  await start(page);
  await enlarge(page, 'top');
  await expect(async () => expect(await ink(view(page, /top view/))).toBe(0)).toPass();
  await button(page, 'Shapes').click();
  await button(page, 'Wing tips').click();
  await inked(view(page, /top view/)).toBeGreaterThan(300);
  /* What this aircraft does not have is not there. */
  await expect(button(page, 'Elevators')).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Layers' }).getByText('One shape')).toBeVisible();
});

test('AC-013-4 a shape changes after closing and opening, and what is above stays above', async ({ page }) => {
  await start(page);
  await enlarge(page, 'top');
  const top = view(page, /top view/);
  await button(page, 'Shapes').click();
  await button(page, 'Draw').click();
  await button(page, 'Rectangle').click();
  await drag(top, [0.45, 0.7], [0.55, 0.8]);
  await expect(settings(page).getByRole('heading', { name: 'Rectangle' })).toBeVisible();
  await button(page, 'Brush').click();
  await settings(page).getByLabel('Color', { exact: true }).fill('#00ff00');
  await drag(top, [0.4, 0.75], [0.6, 0.75]);
  await page.waitForTimeout(900);
  const project = await fileOf(page, 'Control+s');
  await page.reload();
  await painted(page);
  await page.getByRole('region', { name: 'Layers' }).getByRole('button', { name: /^Paint 1/ }).click();
  await button(page, 'Shapes').click();
  await button(page, 'Rectangle').click();
  await settings(page).getByLabel('Width', { exact: true }).fill('30');
  await settings(page).getByLabel('Fill color').fill('#ff00ff');
  await page.keyboard.press('Tab');
  const [shape, line] = await strokesIn(page);
  expect(shape).toMatchObject({ shape: 'Rectangle', color: MAGENTA });
  expect(shape.width).toBeCloseTo(30 * 0.0254);
  expect(line.tool).toBe('brush');
  await enlarge(page, 'top');
  const at = async () => (await pixelsOf(top)).at(0.5, 0.75);
  await expect.poll(async () => { const [r, g] = await at(); return g > 110 && r < 90; }).toBe(true);

  /* A damaged one says so, and changes nothing. */
  const json = JSON.parse(strFromU8(project['project.json']));
  json.layers.find((l: { kind: string }) => l.kind === 'paint').strokes[0].width = -5;
  await page.getByRole('button', { name: 'File', exact: true }).click();
  await page.getByLabel('Open project file').setInputFiles({ name: 'bad.wingpainter', mimeType: 'application/octet-stream', buffer: Buffer.from(zipSync({ 'project.json': strToU8(JSON.stringify(json)) })) });
  await expect(page.getByText('This project file is damaged')).toBeVisible();
  expect(await strokesIn(page)).toHaveLength(2);
});

test('AC-013-6 the same in the three modes and in the download, also on the second texture', async ({ page }) => {
  await start(page);
  await button(page, 'Shapes').click();
  await button(page, 'Wing tips').click();
  await button(page, 'Band').click();
  for (const [name, pane] of [['3D', /in 3D/], ['Texture', /Flat texture/]] as const) {
    await mode(page, name);
    await inked(view(page, pane)).toBeGreaterThan(100);
  }
  await page.getByRole('button', { name: 'Texture 2' }).click();
  await inked(view(page, /Flat texture/)).toBeGreaterThan(100);
  const [tips, band] = await strokesIn<ShapeStroke>(page);
  if (tips.shape !== 'Wing tips' || band.shape !== 'Band') throw new Error('Other shapes.');
  await page.getByRole('banner').getByLabel('Skin name').fill('Shapes');
  const files = await fileOf(page, 'Control+e');
  const [tube, wing] = Object.entries(files)
    .filter(([name]) => name.endsWith('.tga'))
    .sort(([a], [b]) => a.length - b.length)
    .map(([, tga]) => (u: number, v: number) => {
      const i = 18 + ((SIDE - 1 - v) * SIDE + u) * 4;
      return magenta(tga[i + 2], tga[i + 1], tga[i]);
    });
  const seen = [0, 0];
  const wrong: string[] = [];
  for (let v = 0; v < SIDE; v++)
    for (let u = 0; u < SIDE; u++) {
      const texel = texelAt(u, v);
      if (!texel || texel === 'fixed' || texel.part === 2) continue;
      const inside = texel.part ? Math.abs(texel.p[2]) - (tips.tip - tips.width) : band.width / 2 - Math.abs(texel.p[0] - band.at);
      if (Math.abs(inside) < 0.03) continue;
      if ((texel.part ? wing : tube)(u, v) !== inside > 0) wrong.push(`${texel.p}`);
      if (inside > 0) seen[texel.part]++;
    }
  expect(wrong).toEqual([]);
  expect(Math.min(...seen)).toBeGreaterThan(300);
});

test('drawing: Shift makes a circle, Alt begins in the middle, a drag is one step, and Esc takes it back', async ({ page }) => {
  await start(page);
  await enlarge(page, 'left');
  const left = view(page, /left view/);
  await button(page, 'Shapes').click();
  await button(page, 'Draw').click();
  const at = await pointsOf(left);
  const kinds = settings(page).getByRole('group', { name: 'Draw' });
  const draw = async (name: string, end: () => Promise<void>, ...keys: string[]) => {
    await kinds.getByRole('button', { name }).click();
    for (const key of keys) await page.keyboard.down(key);
    await page.mouse.move(...at(0.5, 0.6));
    await page.mouse.down();
    await page.mouse.move(...at(0.55, 0.62), { steps: 6 });
    await end();
    for (const key of keys) await page.keyboard.up(key);
  };
  await draw('Ellipse', () => page.mouse.up(), 'Shift');
  await draw('Ellipse', () => page.mouse.up(), 'Alt');
  const [round, centred] = await strokesIn(page);
  expect(round.width).toBeCloseTo(round.height);
  expect(round.axis).toBe('side');
  expect(centred.width).toBeCloseTo(round.width * 2, 1);
  expect(centred.width).toBeGreaterThan(centred.height * 1.5);

  await kinds.getByRole('button', { name: 'Rectangle' }).click();
  await page.mouse.move(...at(0.4, 0.6));
  await page.mouse.down();
  await page.mouse.move(...at(0.45, 0.63), { steps: 6 });
  await page.keyboard.press('Escape');
  await page.mouse.up();
  expect(await strokesIn(page)).toHaveLength(2);

  /* Drawn, moved and undone: a step each. */
  await button(page, 'Shapes').focus();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.mouse.move(...at(0.52, 0.605));
  await page.mouse.down();
  await page.mouse.move(...at(0.6, 0.605), { steps: 10 });
  await page.mouse.up();
  const moved = await strokesIn(page);
  expect(moved.map((s) => s.x)).not.toEqual([round.x, centred.x]);
  await page.keyboard.press('Control+z');
  expect(await strokesIn(page)).toEqual([round, centred]);
  await page.keyboard.press('Control+z');
  expect(await strokesIn(page)).toEqual([round]);
});

test('AC-013-10 everything with the keyboard only', async ({ page }) => {
  await start(page);
  await button(page, 'Brush').focus();
  await page.keyboard.press('s');
  await expect(button(page, 'Shapes')).toHaveAttribute('aria-pressed', 'true');
  await button(page, 'Band').focus();
  await page.keyboard.press('Enter');
  await button(page, 'Draw').focus();
  await page.keyboard.press('Enter');
  /* Nobody points at the aircraft: it goes to a place of its own. */
  await button(page, 'Ellipse').focus();
  await page.keyboard.press('Enter');
  await expect(settings(page).getByRole('heading', { name: 'Ellipse' })).toBeVisible();
  const before = (await strokesIn(page))[1];
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Shift+ArrowUp');
  const after = (await strokesIn(page))[1];
  const moved = Math.hypot(after.x - before.x, after.y - before.y, after.z - before.z);
  expect(moved).toBeCloseTo(0.0254 * Math.hypot(1, 6), 3);
  await settings(page).getByLabel('Move to').selectOption('Nose');
  expect((await strokesIn(page))[1]).toMatchObject({ axis: 'side', x: 3 });
  /* In a slider, the arrows are for the slider. */
  await settings(page).getByLabel('Angle').focus();
  await page.keyboard.press('ArrowRight');
  expect((await strokesIn(page))[1]).toMatchObject({ x: 3, rotation: 0 });
  await button(page, 'Ellipse').last().focus();
  await page.keyboard.press('Delete');
  await expect(settings(page).getByRole('heading', { name: 'Ellipse' })).toHaveCount(0);
  expect(await strokesIn(page)).toHaveLength(1);
});

test('a click selects what goes with the aircraft too, and an empty place selects nothing', async ({ page }) => {
  await start(page);
  await enlarge(page, 'top');
  await button(page, 'Shapes').click();
  await button(page, 'Wing tips').click();
  await inked(view(page, /top view/)).toBeGreaterThan(300);
  const at = await pointsOf(view(page, /top view/));
  /* The fuselage, and then the end of the left wing. */
  await page.mouse.click(...at(0.25, 0.55));
  await expect(settings(page).getByRole('group', { name: 'Selected shape' })).toHaveCount(0);
  await page.mouse.click(...at(0.5, 0.075));
  await expect(settings(page).getByRole('heading', { name: 'Wing tips' })).toBeVisible();
});

test('signs: a click places one, and its text can be changed', async ({ page }) => {
  await start(page);
  await enlarge(page, 'right');
  await button(page, 'Shapes').click();
  await button(page, 'Signs').click();
  await button(page, 'Own text').click();
  const at = await pointsOf(view(page, /right view/));
  await page.mouse.click(...at(0.5, 0.6));
  await settings(page).getByLabel('Text', { exact: true }).fill('KEEP OUT');
  await expect(settings(page).getByRole('heading', { name: 'KEEP OUT' })).toBeVisible();
  const [sign] = await strokesIn<SignShape>(page);
  expect(sign).toMatchObject({ sign: 'Text', text: 'KEEP OUT', axis: 'side', bothSides: true });
  expect(sign.width).toBeGreaterThan(sign.height * 4);
  await settings(page).getByLabel('Text', { exact: true }).fill('漢');
  await expect(settings(page).getByText('Some of these letters cannot be painted')).toBeVisible();
});

test('a line with Shift goes by 15°', async ({ page }) => {
  await start(page);
  await enlarge(page, 'top');
  await button(page, 'Line').click();
  await page.keyboard.down('Shift');
  await drag(view(page, /top view/), [0.45, 0.75], [0.55, 0.76]);
  await page.keyboard.up('Shift');
  const [{ path }] = await strokesIn<PathStroke>(page);
  const zs = Array.from({ length: path.length / 6 }, (_, i) => path[i * 6 + 2]);
  expect(Math.max(...zs) - Math.min(...zs)).toBeLessThan(0.01);
});

test.describe('with a finger', () => {
  test.use({ hasTouch: true, viewport: { width: 1024, height: 768 } });
  test('AC-013-10 one finger draws and moves, and a second one takes it back', async ({ page }) => {
    await start(page);
    await enlarge(page, 'top');
    await button(page, 'Shapes').tap();
    await button(page, 'Draw').tap();
    await button(page, 'Rectangle').tap();
    const at = await pointsOf(view(page, /top view/));
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', ...points: (readonly [number, number])[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
    const swipe = async (from: readonly [number, number], to: readonly [number, number]) => {
      for (let i = 0; i <= 6; i++) await touch(i ? 'touchMove' : 'touchStart', at(from[0] + ((to[0] - from[0]) * i) / 6, from[1] + ((to[1] - from[1]) * i) / 6));
    };
    await swipe([0.45, 0.68], [0.55, 0.76]);
    await touch('touchEnd');
    const [drawn] = await strokesIn(page);
    expect(drawn).toMatchObject({ shape: 'Rectangle', axis: 'top' });
    await swipe([0.5, 0.72], [0.53, 0.74]);
    await touch('touchEnd');
    const [moved] = await strokesIn(page);
    expect(moved.x).not.toBeCloseTo(drawn.x);
    await swipe([0.53, 0.74], [0.48, 0.74]);
    await touch('touchMove', at(0.48, 0.74), at(0.6, 0.8));
    await touch('touchEnd');
    expect((await strokesIn(page))[0]).toEqual(moved);
  });
});
