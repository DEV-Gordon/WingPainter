import { readFile } from 'node:fs/promises';
import type { Locator, Page } from '@playwright/test';
import type { PaintLayer, Project } from '@wingpainter/engine';
import { strFromU8, unzipSync } from 'fflate';
import { SIDE } from '../../../packages/engine/test/support/toy';
import { enlarge, expect, home, kept, openEditor, openNew, painted, pixelsOf, PLAIN, test } from './site';
import { toyFiles } from './toy-files';

const layers = (page: Page) => page.getByRole('region', { name: 'Layers' });
const settings = (page: Page) => page.getByRole('region', { name: 'Layer settings' });
const rows = (page: Page) => layers(page).getByRole('listitem');
const row = (page: Page, name: string) => rows(page).filter({ has: page.locator('.pick strong', { hasText: new RegExp(`^${name}$`) }) });
const pick = (page: Page, name: string) => row(page, name).locator('.pick');
const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const button = (page: Page, name: string) => settings(page).getByRole('button', { name, exact: true });
const skinName = (page: Page) => page.getByRole('banner').getByLabel('Skin name');
const view3d = (page: Page) => page.getByRole('application', { name: /in 3D/ });
const add = async (page: Page, what: string) => {
  await layers(page).getByRole('button', { name: 'Add', exact: true }).click();
  await layers(page).getByRole('group', { name: 'Add' }).getByRole('button', { name: what, exact: true }).click();
};
const menu = async (page: Page, name: string, what: string) => {
  await row(page, name).hover();
  await row(page, name).getByRole('button', { name: `More for ${name}` }).click();
  await row(page, name).getByRole('group').getByRole('button', { name: what }).click();
};
const fileOf = async (page: Page, keys: string) => {
  const saved = page.waitForEvent('download');
  await page.keyboard.press(keys);
  return unzipSync(await readFile(await (await saved).path()));
};
const projectIn = async (page: Page) => JSON.parse(strFromU8((await fileOf(page, 'Control+s'))['project.json'])) as Project;
/** The sheets of the download, one after another. */
const sheets = async (page: Page) => {
  const zip = await fileOf(page, 'Control+e');
  await press(page, 'Keep painting').click();
  return Buffer.concat(Object.keys(zip).filter((name) => name.endsWith('.tga')).sort().map((name) => zip[name]));
};
const pointsOf = async (on: Locator) => {
  const box = (await on.boundingBox())!;
  return (x: number, y: number) => [box.x + box.width * x, box.y + box.height * y] as const;
};
const settled = (page: Page) => page.waitForTimeout(700);

test('AC-023-1 a new skin has only its base, and five clicks give a skin with camouflage', async ({ page }) => {
  await page.goto('');
  await page.getByRole('button', { name: /^B-52/ }).click();
  await page.getByRole('link', { name: 'Start painting' }).click();
  await painted(page);
  await expect(rows(page)).toHaveCount(1);
  await expect(skinName(page)).toHaveValue('Toy');
  await settings(page).getByRole('group', { name: 'Start with' }).getByRole('button', { name: 'Camouflage' }).click();
  await expect(pick(page, 'Camouflage')).toHaveAttribute('aria-pressed', 'true');
  await expect(skinName(page)).toHaveValue('Toy Tactical');
  await expect(rows(page)).toHaveCount(2);
  const saved = page.waitForEvent('download');
  await page.getByRole('banner').getByRole('button', { name: 'Download' }).click();
  expect((await saved).suggestedFilename()).toBe('Toy_Tactical.zip');
  await press(page, 'Keep painting').click();
  /* What to start with goes away once there is something. */
  await pick(page, 'Base').click();
  await expect(settings(page).getByRole('group', { name: 'Start with' })).toHaveCount(0);
});

test('AC-023-2 every layer is added, deleted, brought back and added again, and the download agrees', async ({ page }) => {
  test.setTimeout(120_000);
  await openNew(page);
  await skinName(page).fill('Layers');
  const bare = await sheets(page);
  for (const [what, name] of [['Camouflage', 'Camouflage'], ['Numbers', 'Numbers'], ['Weathering', 'Weathering'], ['Text', 'Images, text']] as const) {
    await add(page, what);
    await expect(rows(page), what).toHaveCount(2);
    await expect(pick(page, name)).toHaveAttribute('aria-pressed', 'true');
    /* New, it leaves nothing yet. */
    if (what === 'Weathering') await settings(page).getByRole('slider', { name: 'Soot' }).fill('80');
    const worn = await sheets(page);
    expect(worn.equals(bare), what).toBe(false);
    if (what !== 'Text') {
      await press(page, 'Add').click();
      await expect(layers(page).getByRole('group', { name: 'Add' }).getByRole('button', { name: what, exact: true })).toBeDisabled();
      await page.keyboard.press('Escape');
    }
    await menu(page, name, 'Delete');
    await expect(rows(page)).toHaveCount(1);
    expect((await sheets(page)).equals(bare), `${what} deleted`).toBe(true);
    await page.keyboard.press('Control+z');
    await expect(rows(page)).toHaveCount(2);
    expect((await sheets(page)).equals(worn), `${what} back`).toBe(true);
    /* With the keyboard. */
    await pick(page, name).focus();
    await page.keyboard.press('Delete');
    await expect(rows(page)).toHaveCount(1);
    await expect(pick(page, 'Base')).toHaveAttribute('aria-pressed', 'true');
  }
  /* The base has no Delete, and its key does nothing. */
  await pick(page, 'Base').focus();
  await page.keyboard.press('Delete');
  await expect(rows(page)).toHaveCount(1);
  /* Whatever the order, each one goes to its place. */
  for (const what of ['Camouflage', 'Weathering', 'Paint layer', 'Numbers']) await add(page, what);
  await expect(rows(page).locator('.pick strong')).toHaveText(['Weathering', 'Numbers', 'Paint 1', 'Camouflage', 'Base']);
});

test('the menu of a layer opens with the right button, and a paint layer has its own things', async ({ page }) => {
  await openEditor(page);
  await add(page, 'Paint layer');
  await row(page, 'Numbers').click({ button: 'right' });
  const menuOf = (name: string) => row(page, name).getByRole('group').getByRole('button');
  await expect(menuOf('Numbers')).toHaveText(['Show only this layer', /^Delete/]);
  await page.keyboard.press('Escape');
  await row(page, 'Base').click({ button: 'right' });
  await expect(menuOf('Base')).toHaveText(['Show only this layer']);
  await page.keyboard.press('Escape');
  await row(page, 'Paint 1').click({ button: 'right' });
  await expect(menuOf('Paint 1')).toHaveText(['Rename', 'Duplicate', 'Merge down', 'Show only this layer', /^Delete/]);
  await menuOf('Paint 1').filter({ hasText: 'Rename' }).click();
  const field = layers(page).getByLabel('Layer name');
  await expect(field).toBeFocused();
  await page.keyboard.type('Shark');
  await page.keyboard.press('Enter');
  await expect(pick(page, 'Shark')).toBeVisible();
  await menu(page, 'Shark', 'Rename');
  await field.fill('Other');
  await page.keyboard.press('Escape');
  await expect(pick(page, 'Shark')).toBeVisible();
  await menu(page, 'Shark', 'Duplicate');
  await expect(rows(page)).toHaveCount(7);
});

test('AC-023-5 the line says where a layer falls, and there is none where it cannot go', async ({ page }) => {
  await openEditor(page);
  const boxes = async (name: string) => (await row(page, name).boundingBox())!;
  const over = async (name: string, part: number) => {
    const { x, y, height } = await boxes(name);
    await page.mouse.move(x + 60, y + height * part, { steps: 4 });
  };
  const line = page.locator('wp-layer-list li:is(.above, .below)');
  await over('Weathering', 0.5);
  await page.mouse.down();
  await over('Images, text', 0.8);
  await expect(row(page, 'Weathering')).toHaveClass(/moving/);
  /* Between the images and the numbers. */
  await expect(row(page, 'Numbers')).toHaveClass(/above/);
  await expect(line).toHaveCount(1);
  await over('Base', 0.8);
  await expect(line).toHaveCount(0);
  await over('Weathering', 0.8);
  await expect(line).toHaveCount(0);
  await over('Camouflage', 0.8);
  await expect(row(page, 'Base')).toHaveClass(/above/);
  await page.mouse.up();
  await expect(rows(page).locator('.pick strong')).toHaveText(['Images, text', 'Numbers', 'Camouflage', 'Weathering', 'Base']);
  await expect(page.locator('wp-layer-list li:is(.above, .below, .moving)')).toHaveCount(0);
  await page.keyboard.press('Control+z');
  await expect(rows(page).locator('.pick strong').first()).toHaveText('Weathering');
});

test('AC-023-6 only one layer on the aircraft changes nothing of the skin', async ({ page }) => {
  await openEditor(page);
  await skinName(page).fill('Alone');
  /* Its frame is on the aircraft before and after. */
  await pick(page, 'Numbers').click();
  await settled(page);
  const [before, project, whole] = [await sheets(page), await projectIn(page), await view3d(page).screenshot(PLAIN)];
  await menu(page, 'Numbers', 'Show only this layer');
  const line = page.getByRole('status').filter({ hasText: 'Only Numbers is shown. Your skin has not changed.' });
  await expect(line).toBeVisible();
  await settled(page);
  expect((await view3d(page).screenshot(PLAIN)).equals(whole)).toBe(false);
  expect((await sheets(page)).equals(before)).toBe(true);
  expect(await projectIn(page)).toEqual(project);
  await press(page, 'Show all').click();
  await expect(line).toHaveCount(0);
  /* Away from the cube, which lights up. */
  await page.mouse.move(2, 2);
  await expect.poll(async () => (await view3d(page).screenshot(PLAIN)).equals(whole)).toBe(true);
  /* Another layer, one more and one less end it. */
  await menu(page, 'Numbers', 'Show only this layer');
  await pick(page, 'Base').click();
  await expect(line).toHaveCount(0);
  await menu(page, 'Numbers', 'Show only this layer');
  await menu(page, 'Weathering', 'Delete');
  await expect(line).toHaveCount(0);
  /* The picture for the list has all of it: the camouflage too. */
  await menu(page, 'Base', 'Show only this layer');
  await home(page);
  await page.getByRole('button', { name: 'My skins' }).click();
  await expect(page.getByRole('listitem').locator('img')).toBeVisible();
});

test('AC-023-7 a shape is hidden, moved and copied, and the download agrees', async ({ page }) => {
  await openNew(page);
  await skinName(page).fill('Shapes');
  await add(page, 'Paint layer');
  const bare = await sheets(page);
  await button(page, 'Shapes').click();
  await button(page, 'Nose').click();
  await button(page, 'Draw').click();
  await button(page, 'Ellipse').press('Enter');
  const both = await sheets(page);
  const list = settings(page).locator('wp-fold li');
  const names = list.locator('.pick');
  await expect(names).toHaveText(['Ellipse', 'Nose']);
  await list.getByRole('button', { name: 'Hide Ellipse' }).click();
  expect((await sheets(page)).equals(both)).toBe(false);
  await list.getByRole('button', { name: 'Hide Nose' }).click();
  expect((await sheets(page)).equals(bare)).toBe(true);
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  expect((await sheets(page)).equals(both)).toBe(true);
  await list.getByRole('button', { name: 'Move Ellipse down' }).click();
  await expect(names).toHaveText(['Nose', 'Ellipse']);
  await page.keyboard.press('Control+z');
  await settings(page).getByRole('group', { name: 'Selected shape' }).getByRole('button', { name: 'Duplicate' }).click();
  await expect(names).toHaveText(['Ellipse', 'Ellipse', 'Nose']);
  await expect(names.first()).toHaveAttribute('aria-pressed', 'true');
  const { strokes } = (await projectIn(page)).layers.find((l): l is PaintLayer => l.kind === 'paint')!;
  const [, one, two] = strokes as unknown as readonly { id: string; x: number; y: number; z: number }[];
  expect(Math.hypot(two.x - one.x, two.y - one.y, two.z - one.z)).toBeCloseTo(8 * 0.0254 * Math.SQRT2);
  expect(two.id).not.toBe(one.id);
});

for (const language of ['en', 'es'])
  test(`AC-023-8 a written value is the same as the slider, in ${language}`, async ({ page }) => {
    await page.addInitScript((value) => localStorage.setItem('wingpainter-language', value), language);
    const say = (text: string) => (language === 'en' ? text : ({ 'Skin name': 'Nombre de la skin', 'Layer settings': 'Ajustes de la capa', Size: 'Tamaño' })[text] ?? text);
    await openEditor(page, 'toy', (text) => (language === 'en' ? text.split('|')[0] : ({ 'Skin name': 'Nombre de la skin', 'Opening the aircraft': 'Abriendo el avión', Painting: 'Pintando' })[text] ?? text));
    const panel = page.locator('.settings');
    const slider = panel.locator('wp-slider').first().locator('[type=range]');
    const field = panel.locator('wp-slider').first().locator('.exact');
    await expect(field).toHaveValue('150%');
    await field.fill('90');
    await page.keyboard.press('Enter');
    await expect(slider).toHaveValue('90');
    await expect(field).toHaveValue('90%');
    for (const [wrong, stays] of [['much', '90%'], ['', '90%'], ['999', '250%'], ['-5 %', '40%']]) {
      await field.fill(wrong);
      await field.blur();
      await expect(field).toHaveValue(stays);
    }
    await field.fill('100');
    await page.keyboard.press('Escape');
    await field.blur();
    await expect(field).toHaveValue('40%');
    /* A length, in the unit of each language. */
    await page.locator('.layers .pick').filter({ has: page.locator('strong', { hasText: /^(Numbers|Números)$/ }) }).click();
    /* The camouflage has a size too, until its panel goes away. */
    await expect(panel.getByRole('group', { name: language === 'en' ? 'Where' : 'Dónde' })).toBeVisible();
    const size = panel.locator('wp-slider').filter({ hasText: say('Size') }).last();
    await size.locator('.exact').fill(language === 'en' ? '2 ft' : '1,2 m');
    await page.keyboard.press('Enter');
    await expect(size.locator('.exact')).toHaveValue(language === 'en' ? '2.0 ft' : /^1[.,]2 m$/);
    await size.locator('.exact').fill(language === 'en' ? '30 in' : '60 cm');
    await page.keyboard.press('Enter');
    await expect(size.locator('.exact')).toHaveValue(language === 'en' ? '2.5 ft' : '60 cm');
  });

test('AC-023-9 the last colours that painted are there the next day, without repeating', async ({ page }) => {
  await openNew(page);
  await add(page, 'Paint layer');
  await button(page, 'Fill').click();
  const colors = ['#112233', '#223344', '#334455', '#445566', '#556677', '#667788', '#778899'];
  for (const color of [...colors, colors[3]]) {
    await settings(page).getByLabel('Color', { exact: true }).fill(color);
    await button(page, 'Fill the area').click();
  }
  /* This one was only looked at. */
  await settings(page).getByLabel('Color', { exact: true }).fill('#abcdef');
  const last = () => settings(page).getByRole('group', { name: 'Recent colors' }).getByRole('button').evaluateAll((all) => all.map((each) => each.getAttribute('aria-label')!.slice(4)));
  const wanted = [colors[3], colors[6], colors[5], colors[4], colors[2], colors[1]];
  await expect.poll(last).toEqual(wanted);
  await expect(page.getByText('Saved in this browser')).toBeVisible();
  await page.reload();
  await painted(page);
  await pick(page, 'Paint 1').click();
  await expect.poll(last).toEqual(wanted);
  await settings(page).getByRole('group', { name: 'Recent colors' }).getByRole('button').nth(1).click();
  await expect(settings(page).getByLabel('Color', { exact: true })).toHaveValue(colors[6]);
});

test('AC-023-10 a copy from File is another skin', async ({ page }) => {
  await openEditor(page);
  await skinName(page).fill('First');
  await expect(page.getByText('Saved in this browser')).toBeVisible();
  const first = page.url();
  await press(page, 'File').click();
  await press(page, 'Duplicate this skin').click();
  await expect(skinName(page)).toHaveValue('First copy');
  await expect.poll(() => page.url()).not.toBe(first);
  await menu(page, 'Camouflage', 'Delete');
  await page.waitForTimeout(1000);
  expect((await kept(page)).skins).toHaveLength(2);
  await page.goto(first);
  await expect(skinName(page)).toHaveValue('First');
  await expect(pick(page, 'Camouflage')).toBeVisible();
  await press(page, 'File').click();
  await page.getByRole('link', { name: 'My skins' }).click();
  await expect(page.getByRole('heading', { name: 'My skins' })).toBeVisible();
  await expect(page.getByRole('listitem')).toHaveCount(2);
});

test('AC-023-11 the keys do what the list says, and nothing while the user writes', async ({ page }) => {
  await openEditor(page);
  const pressed = (name: string) => expect(page.getByRole('group', { name: 'Viewer mode' }).getByRole('button', { name })).toHaveAttribute('aria-pressed', 'true');
  for (const [key, name] of [['2', 'Views'], ['3', 'Texture'], ['1', '3D']]) {
    await page.keyboard.press(key);
    await pressed(name);
  }
  const light = (name: string) => expect(page.locator('#ways').locator('button', { hasText: new RegExp(`^${name}$`) })).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('d');
  await light('Flat');
  await page.keyboard.press('d');
  await light('Day');
  await page.keyboard.press('h');
  await expect(layers(page)).toBeHidden();
  await page.keyboard.press('h');
  await expect(layers(page)).toBeVisible();
  await page.keyboard.press('?');
  const list = page.getByRole('dialog', { name: 'Keys' });
  await expect(list).toBeVisible();
  await page.keyboard.press('2');
  await pressed('3D');
  await page.keyboard.press('Escape');
  await expect(list).toBeHidden();
  await press(page, 'File').click();
  await page.getByRole('button', { name: /^Keys/ }).click();
  await expect(list).toBeVisible();
  await page.keyboard.press('Escape');
  /* A paint layer, a shape and a text. */
  await add(page, 'Paint layer');
  await page.keyboard.press('Control+d');
  await expect(rows(page)).toHaveCount(7);
  await page.keyboard.press('s');
  await button(page, 'Nose').click();
  await page.keyboard.press('Control+d');
  await expect(settings(page).locator('wp-fold li')).toHaveCount(2);
  await expect(rows(page)).toHaveCount(7);
  await page.keyboard.press('l');
  await expect(button(page, 'Line')).toHaveAttribute('aria-pressed', 'true');
  await add(page, 'Text');
  await press(page, 'Reset view').focus();
  await page.keyboard.press('Control+d');
  await expect(settings(page).getByRole('listitem')).toHaveCount(2);
  const before = await projectIn(page);
  await skinName(page).fill('');
  await skinName(page).pressSequentially('123dh?rl');
  await expect(skinName(page)).toHaveValue('123dh?rl');
  await pressed('3D');
  await light('Day');
  await expect(list).toBeHidden();
  await expect(layers(page)).toBeVisible();
  expect({ ...(await projectIn(page)), name: '' }).toEqual({ ...before, name: '' });
});

test('AC-023-12 without the panels the aircraft takes their room, and the brush still paints', async ({ page }) => {
  await openNew(page);
  await add(page, 'Paint layer');
  await settings(page).getByLabel('Color', { exact: true }).fill('#ff00ff');
  await press(page, 'Views').click();
  await enlarge(page, 'top');
  const top = page.getByRole('application', { name: /top view/ });
  const before = (await top.boundingBox())!;
  await press(page, 'Hide panels').click();
  await expect(settings(page)).toBeHidden();
  const after = (await top.boundingBox())!;
  expect(after.width).toBe(page.viewportSize()!.width);
  expect(after.width - before.width).toBeGreaterThan(400);
  await settled(page);
  const at = await pointsOf(top);
  await page.mouse.move(...at(0.45, 0.7));
  await page.mouse.down();
  await page.mouse.move(...at(0.55, 0.7), { steps: 8 });
  await page.mouse.up();
  await expect.poll(async () => (await pixelsOf(top)).where((r, g, b) => r > 110 && b > 110 && g < 90).count).toBeGreaterThan(100);
  await press(page, 'Show panels').click();
  await expect(settings(page)).toBeVisible();
});

test('AC-023-18 the camouflage goes on the parts that the user marks, and the download agrees', async ({ page }) => {
  await openEditor(page);
  await skinName(page).fill('Parts');
  const where = settings(page).getByRole('group', { name: 'Where' });
  const all = await sheets(page);
  await where.getByLabel('Fuselage').uncheck();
  const two = await sheets(page);
  expect((await projectIn(page)).layers.find((l) => l.kind === 'camouflage')).toMatchObject({ area: ['Wings', 'Tail'] });
  await where.getByLabel('Tail').uncheck();
  await expect(where.getByLabel('Wings')).toBeDisabled();
  const one = await sheets(page);
  expect([two.equals(all), one.equals(two), one.equals(all)]).toEqual([false, false, false]);
  await settled(page);
  await expect(page.getByText('Saved in this browser', { exact: true })).toBeVisible();
  await page.reload();
  await painted(page);
  await expect(where.getByLabel('Tail')).not.toBeChecked();
  await where.getByLabel('Tail').check();
  expect((await sheets(page)).equals(two)).toBe(true);
  await where.getByLabel('Fuselage').check();
  expect((await sheets(page)).equals(all)).toBe(true);
});

test('AC-023-19 no panel has more than two parts that fold, and the help over the aircraft lets the clicks through', async ({ page }) => {
  await openEditor(page);
  await add(page, 'Paint layer');
  await button(page, 'Shapes').click();
  await button(page, 'Nose').click();
  const folds = settings(page).locator('wp-fold');
  expect(await folds.count()).toBeLessThanOrEqual(2);
  for (const name of ['Weathering', 'Images, text', 'Numbers', 'Camouflage', 'Base']) {
    await pick(page, name).click();
    expect(await folds.count(), name).toBeLessThanOrEqual(2);
  }
  await expect(page.locator('.hints')).toContainText('Drag turn');
  const box = (await page.locator('.hints strong').first().boundingBox())!;
  expect(await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.getAttribute('role'), [box.x + 4, box.y + 6])).toBe('application');
  /* The modes end where the settings begin. */
  const [modes, panel] = [(await page.getByRole('group', { name: 'Viewer mode' }).boundingBox())!, (await settings(page).boundingBox())!];
  expect(Math.abs(modes.x + modes.width - panel.x)).toBeLessThanOrEqual(1);
});

test('AC-023-20 Compare shows the skin without the layer in use while it is held, and changes nothing', async ({ page }) => {
  await openEditor(page);
  await skinName(page).fill('Compare');
  const all = await sheets(page);
  const before = await projectIn(page);
  await expect(page.locator('.hints')).toHaveClass(/gone/, { timeout: 15_000 });
  const still = () => view3d(page).screenshot(PLAIN);
  const whole = await still();
  const without = page.locator('[role=status] .message', { hasText: 'Without Camouflage' });
  const same = async () => {
    await expect(without).toHaveCount(0);
    await expect.poll(async () => (await still()).equals(whole)).toBe(true);
  };
  await pick(page, 'Camouflage').focus();
  await page.keyboard.down('c');
  await expect(without).toBeVisible();
  await expect.poll(async () => (await still()).equals(whole)).toBe(false);
  expect(await projectIn(page)).toEqual(before);
  await page.keyboard.up('c');
  await same();
  await press(page, 'Compare').hover();
  await page.mouse.down();
  await expect(without).toBeVisible();
  /* Letting go counts anywhere. */
  await page.mouse.move(700, 500);
  await page.mouse.up();
  await expect(without).toHaveCount(0);
  await press(page, 'Compare').focus();
  await page.keyboard.down('Space');
  await expect(without).toBeVisible();
  await page.keyboard.up('Space');
  await expect(without).toHaveCount(0);
  /* A download in the middle has the whole skin. */
  await pick(page, 'Camouflage').focus();
  await page.keyboard.down('c');
  await expect(without).toBeVisible();
  expect((await sheets(page)).equals(all)).toBe(true);
  await page.keyboard.up('c');
  expect(await projectIn(page)).toEqual(before);
  await pick(page, 'Base').click();
  await expect(press(page, 'Compare')).toBeDisabled();
});

test('AC-023-21 Fill paints the parts that are marked, and the download agrees', async ({ page }) => {
  await openNew(page);
  await skinName(page).fill('Fill');
  await add(page, 'Paint layer');
  await button(page, 'Fill').click();
  const where = settings(page).getByRole('group', { name: 'Where' });
  const bare = await sheets(page);
  await where.getByLabel('Fuselage').uncheck();
  await button(page, 'Fill the area').click();
  const two = await sheets(page);
  expect(two.equals(bare)).toBe(false);
  expect((await projectIn(page)).layers.find((l): l is PaintLayer => l.kind === 'paint')!.strokes).toMatchObject([{ tool: 'fill', area: ['Wings', 'Tail'] }]);
  /* One after the other, they give the same. */
  await page.keyboard.press('Control+z');
  await where.getByLabel('Tail').uncheck();
  await button(page, 'Fill the area').click();
  expect((await sheets(page)).equals(two)).toBe(false);
  await where.getByLabel('Tail').check();
  await where.getByLabel('Wings').uncheck();
  await button(page, 'Fill the area').click();
  expect((await sheets(page)).equals(two)).toBe(true);
});

test('AC-023-22 a double click on a slider goes back to the start, in one step', async ({ page }) => {
  await openEditor(page);
  const size = settings(page).getByRole('slider', { name: 'Size' });
  const began = await size.inputValue();
  await size.fill('220');
  await size.dblclick({ position: { x: 20, y: 6 } });
  await expect(size).toHaveValue(began);
  await settings(page).getByRole('heading', { name: 'Colors' }).click();
  await page.keyboard.press('Control+z');
  await expect(size).toHaveValue('220');
  await add(page, 'Paint layer');
  /* The panel of before has a size too. */
  await expect(button(page, 'Airbrush')).toBeVisible();
  const brush = settings(page).getByRole('slider', { name: 'Size' });
  const wide = await brush.inputValue();
  await brush.fill('90');
  await brush.dblclick({ position: { x: 20, y: 6 } });
  await expect(brush).toHaveValue(wide);
});

test('AC-023-23 a click on a number of the aircraft chooses its layer, and moves nothing', async ({ page }) => {
  await openEditor(page);
  await pick(page, 'Numbers').click();
  await settings(page).getByLabel('Color', { exact: true }).fill('#ff00ff');
  await page.keyboard.press('Escape');
  await press(page, 'Views').click();
  await enlarge(page, 'left');
  const left = page.getByRole('application', { name: /left view/ });
  await settled(page);
  const at = await pointsOf(left);
  const { x, y, count } = (await pixelsOf(left)).where((red, green, blue) => red > 110 && blue > 110 && green < 90);
  expect(count).toBeGreaterThan(50);
  const before = await projectIn(page);
  await pick(page, 'Base').click();
  await page.mouse.click(...at(x, y));
  await expect(pick(page, 'Numbers')).toHaveAttribute('aria-pressed', 'true');
  expect(await projectIn(page)).toEqual(before);
  /* A drag moves the view, and outside a mark nothing is chosen. */
  await pick(page, 'Base').click();
  await page.mouse.click(...at(0.02, 0.5));
  await expect(pick(page, 'Base')).toHaveAttribute('aria-pressed', 'true');
  /* With a brush, the click paints. */
  await add(page, 'Paint layer');
  await page.mouse.click(...at(x, y));
  await expect(pick(page, 'Paint 1')).toHaveAttribute('aria-pressed', 'true');
});

test('AC-023-24 the help goes away by itself, and comes back with another tool or with the mouse near', async ({ page }) => {
  await openEditor(page);
  const help = page.locator('.hints');
  const gone = () => expect(help).toHaveClass(/gone/, { timeout: 15_000 });
  await expect(help).not.toHaveClass(/gone/);
  await gone();
  const at = await pointsOf(view3d(page));
  await page.mouse.move(...at(0.5, 0.5));
  await expect(help).toHaveClass(/gone/);
  await page.mouse.move(...at(0.5, 0.99));
  await expect(help).not.toHaveClass(/gone/);
  await page.mouse.move(...at(0.5, 0.4));
  await gone();
  await add(page, 'Paint layer');
  await expect(help).not.toHaveClass(/gone/);
  /* It stays for as long as a click is waited for. */
  await pick(page, 'Numbers').click();
  await button(page, 'Place freely').click();
  await page.waitForTimeout(9500);
  await expect(help).not.toHaveClass(/gone/);
});

test('AC-023-25 the colours of a camouflage go to another skin, also the next day', async ({ page }) => {
  await openEditor(page);
  await expect(button(page, 'Paste the colors')).toBeDisabled();
  await settings(page).getByLabel('Color 1').fill('#ff8800');
  const colors = () => settings(page).locator('wp-color input').evaluateAll((all) => all.map((each) => (each as HTMLInputElement).value));
  const mine = await colors();
  await button(page, 'Copy the colors').click();
  await expect(settings(page).getByRole('status')).toContainText('Copied');
  await expect(button(page, 'Paste the colors')).toBeDisabled();
  await settled(page);
  await page.reload();
  await painted(page);
  await press(page, 'File').click();
  await press(page, 'New skin').click();
  await expect(rows(page)).toHaveCount(1);
  await add(page, 'Camouflage');
  expect(await colors()).not.toEqual(mine);
  await button(page, 'Paste the colors').click();
  await expect.poll(colors).toEqual(mine);
  await page.keyboard.press('Control+z');
  await expect.poll(colors).not.toEqual(mine);
});

test('zoom has its buttons in the three modes, and what was folded stays folded', async ({ page }) => {
  await openEditor(page);
  for (const mode of ['3D', 'Views', 'Texture']) {
    await press(page, mode).click();
    await settled(page);
    const pane = page.getByRole('application').first();
    const start = await pane.screenshot(PLAIN);
    await press(page, 'Zoom in').click();
    await settled(page);
    expect((await pane.screenshot(PLAIN)).equals(start), mode).toBe(false);
    await press(page, 'Reset view').click();
    await expect.poll(async () => (await pane.screenshot(PLAIN)).equals(start), mode).toBe(true);
  }
  await expect(settings(page).getByRole('group', { name: 'Pattern' })).toBeVisible();
  await button(page, 'Pattern').click();
  await expect(settings(page).getByRole('group', { name: 'Pattern' })).toHaveCount(0);
  await page.reload();
  await painted(page);
  await expect(button(page, 'Pattern')).toHaveAttribute('aria-expanded', 'false');
  await expect(button(page, 'Schemes')).toHaveAttribute('aria-expanded', 'true');
});

const near = [-1, 0, 1].flatMap((r) => [-1, 0, 1].flatMap((g) => [-1, 0, 1].map((b) => [r, g, b] as const)));
const look = async (page: Page, ...choices: readonly string[]) => {
  await press(page, 'Look').click();
  for (const choice of choices) await page.locator('#ways').getByRole('button', { name: choice, exact: true }).click();
  await page.keyboard.press('Escape');
  await settled(page);
};

test('AC-023-13 no way to look changes the skin, and without light the colours are those of the file', async ({ page }) => {
  test.setTimeout(120_000);
  await openNew(page);
  await skinName(page).fill('Light');
  await settings(page).getByLabel('Underside in its own color').uncheck();
  await settled(page);
  const [sheet, project] = [await sheets(page), await projectIn(page)];
  /* The colours of the file, with the shades that the aircraft has painted on it, and one more or less for the graphics card. */
  const inFile = new Set<number>();
  for (let i = 18; i < sheet.length; i += 4)
    if (sheet[i] < sheet[i + 2]) for (const [r, g, b] of near) inFile.add(((sheet[i + 2] + r) << 16) | ((sheet[i + 1] + g) << 8) | (sheet[i] + b));
  const seen = new Set<string>();
  const alike: number[] = [];
  for (const light of ['Day', 'Sunset', 'Overcast', 'Night', 'Flat']) {
    await look(page, light);
    seen.add((await view3d(page).screenshot(PLAIN)).toString('base64'));
    const { where } = await pixelsOf(view3d(page));
    const aircraft = where((r, _g, b) => r > b + 12).count;
    const same = where((r, g, b) => r > b + 12 && inFile.has((r << 16) | (g << 8) | b)).count;
    if (light === 'Flat') expect(aircraft).toBeGreaterThan(50_000);
    alike.push(same / Math.max(1, aircraft));
  }
  const flat = alike.pop()!;
  expect(flat).toBeGreaterThan(0.98);
  expect(Math.max(...alike)).toBeLessThan(0.9);
  expect(seen.size).toBe(5);
  /* The sun moves only where there is one. */
  const ways = page.locator('#ways');
  await press(page, 'Look').click();
  await expect(ways.getByRole('slider')).toHaveCount(0);
  await ways.getByRole('button', { name: 'Day', exact: true }).click();
  await settled(page);
  const day = await view3d(page).screenshot(PLAIN);
  await ways.getByRole('slider', { name: 'Around' }).fill('-150');
  await ways.getByRole('slider', { name: 'Height' }).fill('20');
  await settled(page);
  expect((await view3d(page).screenshot(PLAIN)).equals(day)).toBe(false);
  await ways.getByRole('button', { name: 'Reset the sun' }).click();
  await expect.poll(async () => (await view3d(page).screenshot(PLAIN)).equals(day)).toBe(true);
  await page.keyboard.press('Escape');
  for (const show of ['Shape', 'Same paint on both sides', 'Paint']) {
    await look(page, show, 'Sky blue');
    expect((await sheets(page)).equals(sheet)).toBe(true);
  }
  expect(await projectIn(page)).toEqual(project);
  /* Remembered, except what it shows. */
  await look(page, 'Shape', 'Overcast');
  await page.reload();
  await painted(page);
  const on = page.locator('#ways [aria-pressed=true]');
  await expect(on).toHaveText(['Overcast', 'Paint', 'Sky blue']);
});

test('AC-023-16 the stripes mark what both sides share, and no other place', async ({ page }) => {
  const pink = (r: number, g: number, b: number) => r > 150 && g < 80 && b > 60 && b < 220;
  await openNew(page);
  await look(page, 'Flat', 'Same paint on both sides');
  expect((await pixelsOf(view3d(page))).where(pink).count).toBe(0);
  /* The same aircraft, with the left wing on the texels of the right one. */
  const { body } = (await toyFiles).get('toy/maps/viewer.glb')!;
  const glb = Buffer.from(body as Buffer);
  const long = glb.readUInt32LE(12);
  const model = JSON.parse(glb.subarray(20, 20 + long).toString()) as { meshes: { name: string; primitives: { attributes: Record<string, number> }[] }[]; accessors: { bufferView: number; count: number }[]; bufferViews: { byteOffset: number }[] };
  const { attributes } = model.meshes.find(({ name }) => name === 'paint-2')!.primitives[0];
  const startOf = (accessor: number) => 28 + long + model.bufferViews[model.accessors[accessor].bufferView].byteOffset;
  const [position, uv] = [startOf(attributes['POSITION']), startOf(attributes['TEXCOORD_0'])];
  for (let i = 0; i < model.accessors[attributes['POSITION']].count; i++) {
    if (glb.readFloatLE(position + i * 12 + 8) > -0.5) continue;
    const v = glb.readFloatLE(uv + i * 8 + 4);
    glb.writeFloatLE(601 / SIDE - v, uv + i * 8 + 4);
  }
  await page.route('**/toy/maps/viewer.glb', (route) => route.fulfill({ body: glb, contentType: 'model/gltf-binary' }));
  await page.reload();
  await painted(page);
  await look(page, 'Same paint on both sides');
  await page.getByRole('button', { name: 'Look from a side' }).focus();
  await expect.poll(async () => (await pixelsOf(view3d(page))).where(pink).count).toBeGreaterThan(2000);
  /* The tube, in the middle, has none. */
  await look(page, 'Paint');
  expect((await pixelsOf(view3d(page))).where(pink).count).toBe(0);
});
