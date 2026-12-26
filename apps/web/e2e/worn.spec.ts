import sharp from 'sharp';
import { mkdirSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Page, TestInfo } from '@playwright/test';
import type { Project } from '@wingpainter/engine';
import { strFromU8, unzipSync } from 'fflate';
import { chooserGives, gameFiles, withLargeTextures, written, type Files } from './invented-game';
import { enlarge, expect, openEditor, painted, pixelsOf, PLAIN, skinMenu, test, within } from './site';

type Color = readonly [number, number, number];
/** A sheet of 32 bits as the game writes them, with other colours in each texel unless it is of one. */
const sheet = (side: number, plain?: Color): Uint8Array<ArrayBuffer> => {
  const bytes = new Uint8Array(18 + side * side * 4);
  bytes.set([0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, side & 255, side >> 8, side & 255, side >> 8, 32, 8]);
  for (let i = 0, at = 18; i < side * side; i++, at += 4) {
    const [r, g, b] = plain ?? [i & 255, (i >> 11) & 255, (i * 7 + (i >> 9)) & 255];
    bytes[at] = b;
    bytes[at + 1] = g;
    bytes[at + 2] = r;
    bytes[at + 3] = 255;
  }
  return bytes;
};
const blk = (...pairs: readonly (readonly [string, string])[]) => new TextEncoder().encode(`name:t="user"\r\n${pairs.map(([from, to]) => `replace_tex{\r\n  from:t="${from}"\r\n  to:t="${to}"\r\n}\r\n`).join('')}`);
const RED: Color = [200, 30, 40];

const game = (more: Files = {}): Files => ({ ...gameFiles(), 'UserSkins/template_su_25/su_25.blk': blk(['tank_c*', 'tank.tga'], ['su_25_c*', 'su_25.tga']), 'UserSkins/template_su_25/su_25.tga': sheet(2048), ...more });

const layers = (page: Page) => page.getByRole('region', { name: 'Layers' });
const settings = (page: Page) => page.getByRole('region', { name: 'Layer settings' });
const picker = (page: Page) => page.getByRole('dialog', { name: 'Skin from your game' });
const inHand = (page: Page) => picker(page).getByLabel('Choose the files of a skin');
const name = (page: Page) => page.getByRole('banner').getByLabel('Skin name');
const saved = (page: Page) => expect(page.getByText('Saved in this browser', { exact: true })).toBeVisible();
const accepted = (page: Page) => page.addInitScript(() => localStorage.setItem('wingpainter-authors', 'yes'));
const ask = async (page: Page) => {
  await layers(page).getByRole('button', { name: 'Add' }).click();
  await layers(page).getByRole('group', { name: 'Add' }).getByRole('button', { name: 'Skin from your game' }).click();
};
const openSu25 = async (page: Page, files: Files) => {
  await page.addInitScript(() => document.addEventListener('readystatechange', () => delete document.documentElement.dataset['aircraft']));
  await chooserGives(page, files);
  await page.getByRole('button', { name: 'Find my War Thunder' }).click();
  await expect(page.getByRole('status')).toHaveText('5 aircraft');
  await page.getByRole('button', { name: /^Su-25/ }).click();
  await page.getByRole('link', { name: 'Start painting' }).click();
  await painted(page);
};
const download = async (page: Page, press: string) => {
  const file = page.waitForEvent('download');
  await page.keyboard.press(press);
  return unzipSync(await readFile(await (await file).path()));
};
const wornKept = (page: Page) =>
  page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve) => {
      const request = indexedDB.open('wingpainter');
      request.onsuccess = () => resolve(request.result);
    });
    const count = await new Promise<number>((resolve) => {
      const request = db.transaction('worn').objectStore('worn').count();
      request.onsuccess = () => resolve(request.result);
    });
    db.close();
    return count;
  });
const bodyOf = (skin: Record<string, Uint8Array>, end: string) => Object.entries(skin).find(([name]) => name.endsWith(end))![1];
const colours = (tga: Uint8Array) => {
  const view = new Uint32Array(tga.slice(18).buffer);
  return view.map((v) => v & 0xffffff);
};

test('AC-017-1 AC-017-2 AC-017-8 three clicks to a template, and alone it comes out as it came in', async ({ page }) => {
  test.setTimeout(120_000);
  await accepted(page);
  const sent: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postData() || request.url().length > 300) sent.push(`${request.method()} ${request.url()}`);
  });
  await openSu25(page, game());
  await layers(page).getByRole('button', { name: 'Add' }).click();
  await layers(page).getByRole('group', { name: 'Add' }).getByRole('button', { name: 'Skin from your game' }).click();
  await picker(page).getByRole('button', { name: /^template_su_25/ }).click();
  await expect(picker(page)).toBeHidden();
  await expect(layers(page).getByRole('button', { name: /^template_su_25/ })).toHaveAttribute('aria-pressed', 'true');
  await name(page).fill('Same');
  const skin = await download(page, 'Control+e');
  const tga = bodyOf(skin, '/su_25.tga');
  expect(tga.length).toBe(18 + 2048 * 2048 * 4);
  expect(Buffer.compare(new Uint8Array(colours(tga).buffer), new Uint8Array(colours(sheet(2048)).buffer))).toBe(0);
  expect(sent).toEqual([]);
  expect(await written(page)).toEqual([]);
});

test('AC-017-2 at 4096 too, strip by strip', async ({ page }, info) => {
  test.setTimeout(240_000);
  await accepted(page);
  await openSu25(page, withLargeTextures(game()));
  /* As files: it is too much for the folder that a test makes. */
  const side = 4096;
  const [large, list] = [info.outputPath('su_25.tga'), info.outputPath('su_25.blk')];
  writeFileSync(large, sheet(side));
  writeFileSync(list, blk(['su_25_c*', 'su_25.tga']));
  await ask(page);
  await inHand(page).setInputFiles([large, list]);
  await expect(picker(page)).toBeHidden({ timeout: 30_000 });
  await name(page).fill('Large');
  const tga = bodyOf(await download(page, 'Control+e'), '/su_25.tga');
  expect(tga.length).toBe(18 + side * side * 4);
  expect(Buffer.compare(new Uint8Array(colours(tga).buffer), new Uint8Array(colours(sheet(side)).buffer))).toBe(0);
});

const folderOf = (info: TestInfo, title: string, files: Files): string => {
  const folder = info.outputPath(title);
  mkdirSync(folder, { recursive: true });
  for (const [name, bytes] of Object.entries(files)) writeFileSync(join(folder, name), bytes);
  return folder;
};
const toySkin = { 'b_52h.blk': blk(['toy_c*', 'one.tga'], ['toy_2_c*', 'two.tga']), 'one.tga': sheet(512, RED), 'two.tga': sheet(512, RED) };
const files = (skin: Files) => Object.entries(skin).map(([name, bytes]) => ({ name, mimeType: '', buffer: Buffer.from(bytes) }));
const wearToy = async (page: Page, skin: Files = toySkin) => {
  await ask(page);
  await inHand(page).setInputFiles(files(skin));
  await expect(picker(page)).toBeHidden();
};
const isRed = (r: number, g: number, b: number) => r > 90 && g < 60 && b < 70;

test('AC-017-3 it shows in the three modes, what is on top covers it, and its settings change it', async ({ page }) => {
  await accepted(page);
  await openEditor(page);
  await wearToy(page);
  await layers(page).getByRole('button', { name: 'Hide Camouflage' }).click();
  await layers(page).getByRole('button', { name: 'Hide Weathering' }).click();
  for (const mode of ['3D', 'Views', 'Texture']) {
    await page.getByRole('button', { name: mode, exact: true }).click();
    await page.waitForTimeout(500);
    await expect.poll(async () => (await pixelsOf(page.getByRole('application').first())).where(isRed).count, mode).toBeGreaterThan(2000);
  }
  await name(page).fill('Red');
  const tga = bodyOf(await download(page, 'Control+e'), 'b_52h.tga');
  await page.getByRole('button', { name: 'Keep painting' }).click();
  const plain = RED[2] | (RED[1] << 8) | (RED[0] << 16);
  const same = colours(tga).filter((v) => v === plain).length;
  /* The number of the toy covers a bit of it. */
  expect(same).toBeGreaterThan(512 * 512 * 0.9);
  expect(same).toBeLessThan(512 * 512);
  await settings(page).getByRole('slider', { name: 'Saturation' }).fill('-100');
  await expect.poll(async () => (await pixelsOf(page.getByRole('application').first())).where(isRed).count).toBe(0);
  await settings(page).getByRole('button', { name: 'Back to the original' }).click();
  await expect.poll(async () => (await pixelsOf(page.getByRole('application').first())).where(isRed).count).toBeGreaterThan(2000);
  await settings(page).getByRole('button', { name: 'Delete layer' }).click();
  await expect.poll(async () => (await pixelsOf(page.getByRole('application').first())).where(isRed).count).toBe(0);
  await page.keyboard.press('Control+z');
  await expect.poll(async () => (await pixelsOf(page.getByRole('application').first())).where(isRed).count).toBeGreaterThan(2000);
});

test('AC-017-4 the list has only the skins of the open aircraft, whatever their folders are called', async ({ page }) => {
  await accepted(page);
  const small = sheet(256, RED);
  await openSu25(
    page,
    game({
      'UserSkins/template_f_15a/f_15a.blk': blk(['su_25_c*', 'f_15a.tga']),
      'UserSkins/template_f_15a/f_15a.tga': small,
      'UserSkins/Su-25 shark/su_25.blk': blk(['f_15a_c*', 'su_25.tga']),
      'UserSkins/Su-25 shark/su_25.tga': small,
      'UserSkins/Broken/a.blk': blk(['su_25_c*', 'a.tga']),
      'UserSkins/Broken/a.tga': small.slice(0, 900),
      'UserSkins/No file/a.blk': blk(['su_25_c*', 'a.tga']),
      'UserSkins/Notes/readme.txt': new Uint8Array(3),
    }),
  );
  await ask(page);
  const rows = picker(page).getByRole('listitem');
  await expect(rows).toHaveText([/^template_f_15a256 × 256$/, /^template_su_252048 × 2048$/, /^BrokenIt cannot be read$/, /^No filea\.tga is not in its folder$/]);
  await rows.getByRole('button', { name: /^Broken/ }).click();
  await expect(picker(page).getByRole('alert')).toHaveText('Broken: The file is damaged or not complete.');
  await rows.getByRole('button', { name: /^No file/ }).click();
  await expect(picker(page).getByRole('alert')).toContainText('No file is not complete');
  await expect(layers(page).getByRole('listitem')).toHaveCount(1);
});

test('without a skin for the aircraft, it says how to make a template, and looks again', async ({ page }) => {
  await accepted(page);
  await openSu25(page, gameFiles());
  await ask(page);
  await expect(picker(page)).toContainText('There are no skins for the Su-25');
  await expect(picker(page)).toContainText('template_su_25');
  await page.evaluate(
    async ([list, tga]) => {
      const { getFileHandle } = FileSystemDirectoryHandle.prototype;
      let folder = await navigator.storage.getDirectory();
      for (const name of ['War Thunder', 'UserSkins', 'template_su_25']) folder = await folder.getDirectoryHandle(name);
      for (const [name, text] of [['su_25.blk', list], ['su_25.tga', tga]]) {
        const file = await (await getFileHandle.call(folder, name, { create: true })).createWritable();
        await file.write(Uint8Array.from(atob(text), (c) => c.charCodeAt(0)));
        await file.close();
      }
    },
    [blk(['su_25_c*', 'su_25.tga']), sheet(256, RED)].map((bytes) => Buffer.from(bytes).toString('base64')),
  );
  await picker(page).getByRole('button', { name: 'Look again' }).click();
  await expect(picker(page).getByRole('button', { name: /^template_su_25/ })).toBeVisible();
});

test('AC-017-5 a file that cannot be used says why, and the skin stays as it was', async ({ page }, info) => {
  await accepted(page);
  await openEditor(page);
  await ask(page);
  const small = sheet(256, RED);
  const huge = small.slice();
  [huge[13], huge[15]] = [64, 64];
  const sixteen = small.slice();
  sixteen[16] = 16;
  const problem = picker(page).getByRole('alert');
  for (const [skin, why] of [
    [{ 'toy_c.tga': small.slice(0, 5000) }, 'toy_c: The file is damaged or not complete.'],
    [{ 'toy_c.tga': huge }, 'toy_c: Its side has to be 256, 512, 1024, 2048, 4096 or 8192 pixels.'],
    [{ 'toy_c.tga': sixteen }, 'toy_c: It is in a format that cannot be read here. Save it as a TGA of 24 or 32 bits, or as a DDS in BC1, BC3 or BC7.'],
    [{ 'f_15a.tga': small }, 'f_15a.tga is for another aircraft, not for the Toy.'],
    [{ 'a.blk': blk(['f_15a_c*', 'a.tga']), 'a.tga': small }, 'a is for another aircraft, not for the Toy.'],
    [{ 'toy_n.tga': small }, 'toy_n.tga is the relief of a skin. Its paint is the one without _n.'],
    [{ 'photo.png': small }, 'photo.png is not a skin. Choose its .tga.'],
  ] as const) {
    await inHand(page).setInputFiles(files(skin));
    await expect(problem).toHaveText(why);
  }
  const folder = picker(page).getByLabel('Choose the folder of a skin');
  await folder.setInputFiles(folderOf(info, 'Empty', { 'notes.txt': new Uint8Array(2) }));
  await expect(problem).toContainText('There is no skin in that folder.');
  await expect(layers(page).getByRole('listitem')).toHaveCount(5);
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled();
  expect(await wornKept(page)).toBe(0);
  await folder.setInputFiles(folderOf(info, 'Red shark', toySkin));
  await expect(picker(page)).toBeHidden();
  await expect(layers(page).getByRole('button', { name: /^Red shark/ })).toBeVisible();
});

test('AC-017-6 the project file does not hold it: whoever opens it is asked for that skin', async ({ page }) => {
  await accepted(page);
  await openEditor(page);
  await wearToy(page);
  await settings(page).getByRole('slider', { name: 'Contrast' }).fill('25');
  await name(page).fill('Shared');
  const file = await download(page, 'Control+s');
  expect(Object.keys(file)).toEqual(['project.json']);
  expect(file['project.json'].length).toBeLessThan(10_000);
  expect((JSON.parse(strFromU8(file['project.json'])) as Project).layers.find((l) => l.kind === 'skin')).toMatchObject({ name: 'b_52h', contrast: 25 });
  /* As in the browser of somebody else. */
  await saved(page);
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const open = indexedDB.open('wingpainter');
        open.onsuccess = () => {
          const change = open.result.transaction('worn', 'readwrite');
          change.objectStore('worn').clear();
          change.oncomplete = () => (open.result.close(), resolve());
        };
      }),
  );
  await page.reload();
  await painted(page);
  await expect(layers(page).getByRole('button', { name: /^b_52h/ })).toContainText('Not in this browser');
  await layers(page).getByRole('button', { name: /^b_52h/ }).click();
  await expect(settings(page).getByText('Bring that skin from your game.')).toBeVisible();
  await page.getByRole('button', { name: 'Texture', exact: true }).click();
  await page.waitForTimeout(500);
  await expect.poll(async () => (await pixelsOf(page.getByRole('application').first())).where((r, g, b) => r + g + b > 60).count).toBeGreaterThan(2000);
  await settings(page).getByRole('button', { name: 'Choose the skin' }).click();
  await inHand(page).setInputFiles(files(toySkin));
  await expect(picker(page)).toBeHidden();
  await expect(settings(page).getByRole('slider', { name: 'Contrast' })).toHaveValue('25');
  await layers(page).getByRole('button', { name: 'Hide Camouflage' }).click();
  await expect.poll(async () => (await pixelsOf(page.getByRole('application').first())).where(isRed).count).toBeGreaterThan(2000);
});

test('AC-017-7 the first time it says whose they are, before anything shows, and the download reminds it', async ({ page }) => {
  await openSu25(page, game());
  await ask(page);
  await expect(picker(page)).toContainText('These skins have an author. Changing one for yourself is fine. Do not share or sell the result unless its author lets you. Do not use skins bought on the market.');
  await expect(picker(page).getByRole('listitem')).toHaveCount(0);
  await expect(picker(page).locator('input')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await ask(page);
  await expect(picker(page).getByRole('listitem')).toHaveCount(0);
  await picker(page).getByRole('button', { name: 'I understand' }).click();
  await picker(page).getByRole('button', { name: /^template_su_25/ }).click();
  await expect(picker(page)).toBeHidden();
  const dialog = page.getByRole('dialog', { name: 'Your skin is ready' });
  await page.keyboard.press('Control+e');
  await expect(dialog).toContainText('This skin starts from template_su_25, which has an author. Do not share or sell it unless its author lets you.');
  await page.keyboard.press('Escape');
  await settings(page).getByRole('button', { name: 'Delete layer' }).click();
  await page.keyboard.press('Control+e');
  await expect(dialog).toBeVisible();
  await expect(dialog).not.toContainText('has an author');
  await page.keyboard.press('Escape');
  await page.reload();
  await painted(page);
  await ask(page);
  await expect(picker(page).getByRole('button', { name: /^template_su_25/ })).toBeVisible();
});

test('AC-017-9 a setting of the skin shows in under 100 ms', async ({ page }) => {
  test.setTimeout(120_000);
  await accepted(page);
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
  await openSu25(page, game());
  await ask(page);
  await picker(page).getByRole('button', { name: /^template_su_25/ }).click();
  for (const [label, values] of [['Brightness', ['10', '20', '30']], ['Saturation', ['10', '-20', '30']], ['Amount', ['10', '20', '30']], ['Opacity', ['90', '80', '70']]] as const) {
    const times: number[] = [];
    for (const value of values) {
      /* The full sheet comes half a second later, and takes its time. */
      await page.waitForTimeout(4000);
      times.push(
        await settings(page).getByRole('slider', { name: label }).evaluate(async (input: HTMLInputElement, value) => {
          const { shown } = window as unknown as { shown: number[] };
          shown.length = 0;
          const start = performance.now();
          input.value = value;
          input.dispatchEvent(new Event('input', { bubbles: true }));
          while (!shown.length) await new Promise((resolve) => setTimeout(resolve, 2));
          return shown[0] - start;
        }, value),
      );
    }
    times.sort((a, b) => a - b);
    console.log(`${label} of a skin: ${times.map((t) => t.toFixed(0)).join(', ')} ms`);
    expect(times[1]).toBeLessThan(within(100));
  }
});

test('AC-017-10 deleting the skin frees the room of its picture, and so does replacing it', async ({ page }) => {
  await accepted(page);
  await openEditor(page);
  await wearToy(page);
  await settings(page).getByRole('button', { name: 'Replace' }).click();
  await inHand(page).setInputFiles(files({ 'toy_c.tga': sheet(256, RED) }));
  await expect(picker(page)).toBeHidden();
  await expect(settings(page)).toContainText('It takes 1 MB in this browser');
  await name(page).fill('Gone');
  await saved(page);
  expect(await wornKept(page)).toBe(2);
  await page.getByRole('link', { name: 'WingPainter' }).click();
  await expect(page.getByRole('heading', { name: 'My skins' })).toBeVisible();
  await expect.poll(() => wornKept(page)).toBe(1);
  await skinMenu(page, 'Gone', 'Delete');
  await page.getByRole('button', { name: 'Delete skin' }).click();
  await expect.poll(() => wornKept(page)).toBe(0);
});

test('AC-023-4 AC-023-17 AC-017-1 a skin of the game shows as soon as it is chosen, and a camouflage over it lets it show', async ({ page }) => {
  await accepted(page);
  await openEditor(page);
  await page.getByRole('button', { name: 'Texture', exact: true }).click();
  const some = async () => (await pixelsOf(page.getByRole('application').first())).where((r, g, b) => r > g + 35 && r > b + 35).count;
  await page.waitForTimeout(500);
  const before = await some();
  const undo = page.getByRole('button', { name: 'Undo', exact: true });
  /* The camouflage that hid it, in the same step. */
  await wearToy(page);
  await expect(settings(page).getByRole('status')).toHaveText('The camouflage over it is now at 50 %, so that both show.');
  await expect.poll(some).toBeGreaterThan(before + 2000);
  await layers(page).getByRole('button', { name: /^Camouflage/ }).click();
  const opacity = settings(page).getByRole('slider', { name: 'Opacity' });
  await expect(opacity).toHaveValue('50');
  /* AC-023-17 Where it stops is set here, and a scheme does not move it. */
  const free = settings(page).getByLabel('Leave the underside free');
  await expect(free).toBeChecked();
  const edges = settings(page).getByRole('group', { name: 'Underside edge' });
  await edges.getByRole('button', { name: 'Zigzag' }).click();
  await settings(page).getByRole('group', { name: 'Schemes', exact: true }).getByRole('button').nth(1).click();
  await expect(edges.getByRole('button', { name: 'Zigzag' })).toHaveAttribute('aria-pressed', 'true');
  await expect(opacity).toHaveValue('50');
  await page.screenshot({ path: test.info().outputPath('underside.png') });
  await free.uncheck();
  await expect(edges).toHaveCount(0);
  for (let i = 0; i < 3; i++) await undo.click();
  await expect(free).toBeChecked();
  /* What mixes them goes first. */
  await expect(settings(page).getByRole('slider').first()).toHaveAccessibleName('Opacity');
  await expect(settings(page).getByRole('heading')).toHaveText(['Camouflage', 'Schemes', 'Pattern', 'Colors', 'Where']);
  await undo.click();
  await expect(opacity).toHaveValue('100');
  await expect(layers(page).getByRole('listitem')).toHaveCount(5);
  await expect(undo).toBeDisabled();

  /* The other way around. */
  await layers(page).getByRole('button', { name: /^Camouflage/ }).focus();
  await page.keyboard.press('Delete');
  await wearToy(page);
  await expect(settings(page).getByRole('status')).toHaveCount(0);
  await layers(page).getByRole('button', { name: 'Add', exact: true }).click();
  await layers(page).getByRole('group', { name: 'Add' }).getByRole('button', { name: 'Camouflage' }).click();
  await expect(opacity).toHaveValue('50');
  await expect.poll(some).toBeGreaterThan(before + 2000);
  await undo.click();
  await expect(layers(page).getByRole('button', { name: /^Camouflage/ })).toHaveCount(0);
  await expect(layers(page).getByRole('button', { name: /^b_52h/ })).toBeVisible();
});

test('AC-023-17 a click on the aircraft puts the edge there, and the base has no underside while the skin covers it', async ({ page }) => {
  await accepted(page);
  await openEditor(page);
  await wearToy(page);
  await layers(page).getByRole('button', { name: /^Camouflage/ }).click();
  await settings(page).getByRole('group', { name: 'Underside edge' }).getByRole('button', { name: 'Straight' }).click();
  const height = settings(page).getByRole('slider', { name: 'Height' });
  /* Only the skin at first, to know where the body is. */
  const opacity = settings(page).getByRole('slider', { name: 'Opacity' });
  await opacity.fill('0');
  await page.getByRole('button', { name: 'Views', exact: true }).click();
  await enlarge(page, 'left');
  await page.waitForTimeout(600);
  const left = page.getByRole('application', { name: /left view/ });
  const box = (await left.boundingBox())!;
  /* The body, and nothing of the tail over it: its first columns. */
  const { data, info } = await sharp(await left.screenshot(PLAIN)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const at = (pixels: Buffer, x: number, y: number) => [...pixels.subarray((y * info.width + x) * 3, (y * info.width + x) * 3 + 3)];
  const isSkin = ([r, g, b]: readonly number[]) => r > g + 25 && r > b + 25;
  const x = Math.round(info.width * 0.3);
  const body = Array.from({ length: info.height }, (_, y) => y).filter((y) => isSkin(at(data, x, y)));
  const [top, bottom] = [body[0], body.at(-1)!];
  expect(bottom - top).toBeGreaterThan(60);
  await opacity.fill('100');
  const mark = settings(page).getByRole('button', { name: 'Mark it on the aircraft' });
  const waiting = settings(page).getByRole('button', { name: 'Click the aircraft' });
  const before = await height.inputValue();
  await mark.click();
  await expect(waiting).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(mark).toBeVisible();
  await expect(height).toHaveValue(before);
  const found: number[] = [];
  for (const part of [0.45, 0.65]) {
    const y = Math.round(top + (bottom - top) * part);
    await mark.click();
    /* Outside the aircraft it goes on waiting. */
    await page.mouse.click(box.x + x, box.y + 60);
    await expect(waiting).toBeVisible();
    await page.mouse.click(box.x + x, box.y + y);
    await expect(mark).toBeVisible();
    found.push(Number(await height.inputValue()));
    await page.waitForTimeout(700);
    const seen = await sharp(await left.screenshot(PLAIN)).removeAlpha().raw().toBuffer();
    const free = (row: number) => ((pixel) => pixel[0] > 3 * pixel[1])(at(seen, x, row));
    const edge = body.find((row) => free(row))!;
    expect(Math.abs(edge - y)).toBeLessThan(5);
  }
  expect(found[0]).toBeGreaterThan(found[1]);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(height).toHaveValue(String(found[0]));

  await layers(page).getByRole('button', { name: /^Base/ }).click();
  const underside = settings(page).getByLabel('Underside in its own color');
  await expect(underside).toHaveCount(0);
  await expect(settings(page)).toContainText('The skin from your game covers the base.');
  await layers(page).getByRole('button', { name: 'Hide b_52h' }).click();
  await expect(underside).toBeVisible();
  await expect(settings(page).getByRole('slider', { name: 'Height' })).toHaveValue(String(found[0]));
});
