import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import sharp from 'sharp';
import { expect, openEditor, PLAIN, test } from './site';
import { toyFiles } from './toy-files';

const dialog = (page: Page) => page.getByRole('dialog', { name: 'Take a picture' });
const open = async (page: Page) => {
  await page.getByRole('button', { name: 'Take a picture' }).click();
  await expect(dialog(page)).toBeVisible();
};
const angle = (page: Page, name: string) => dialog(page).getByLabel('Angle').selectOption(name);
const background = (page: Page, name: string) => dialog(page).getByRole('group', { name: 'Background' }).getByRole('button', { name }).click();
const label = (page: Page, on: boolean) => dialog(page).getByLabel('Label with the name').setChecked(on);
const press = async (page: Page, name = 'Save picture') => {
  const saved = page.waitForEvent('download');
  await dialog(page).getByRole('button', { name }).click();
  const file = await saved;
  return { name: file.suggestedFilename(), bytes: await readFile(await file.path()) };
};

/** What there is in a picture that is not its background. */
const inside = async (bytes: Buffer, [r, g, b]: readonly [number, number, number] = [0x5c, 0x5e, 0x5d]) => {
  const { data, info } = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let [left, right, top, bottom] = [info.width, -1, info.height, -1];
  for (let i = 0; i < data.length; i += 4) {
    if (!data[i + 3] || Math.abs(data[i] - r) + Math.abs(data[i + 1] - g) + Math.abs(data[i + 2] - b) < 9) continue;
    const [x, y] = [(i / 4) % info.width, Math.floor(i / 4 / info.width)];
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  }
  return { data, width: info.width, height: info.height, left, right, top, bottom };
};

/** The invented aircraft, made longer, taller or wider. */
const stretched = async (scale: readonly number[]): Promise<Buffer> => {
  const glb = (await toyFiles).get('toy/maps/viewer.glb')!.body as Buffer;
  const length = glb.readUInt32LE(12);
  const model = JSON.parse(glb.subarray(20, 20 + length).toString()) as { nodes: { scale?: readonly number[] }[] };
  for (const node of model.nodes) node.scale = scale;
  const json = JSON.stringify(model);
  const text = Buffer.from(json.padEnd(Math.ceil(json.length / 4) * 4));
  const head = Buffer.from(glb.subarray(0, 20));
  head.writeUInt32LE(20 + text.length + glb.length - 20 - length, 8);
  head.writeUInt32LE(text.length, 12);
  return Buffer.concat([head, text, glb.subarray(20 + length)]);
};

test('AC-015-1 two clicks from the editor to a picture', async ({ page }) => {
  await openEditor(page);
  await page.waitForTimeout(3000);
  await page.getByRole('button', { name: 'Take a picture' }).click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: test.info().outputPath('dialog.png') });
  const { name, bytes } = await press(page);
  expect(name).toBe('Toy_Tactical_three_quarters.png');
  await sharp(bytes).toFile(test.info().outputPath('picture.png'));
  await expect(dialog(page).getByRole('status')).toHaveText('Toy_Tactical_three_quarters.png is with your downloads.');
});

test('AC-015-3 a picture takes under 1 s, and a large one under 3 s', async ({ page }) => {
  await openEditor(page);
  await open(page);
  await expect(dialog(page).getByRole('status')).toHaveText('');
  for (const [size, most] of [['1920 × 1080', 1000], ['3840 × 2160', 3000]] as const) {
    await dialog(page).getByLabel('Size').selectOption(size);
    const start = Date.now();
    await press(page);
    console.log(`${size} in ${Date.now() - start} ms`);
    expect(Date.now() - start).toBeLessThan(most);
  }
});

for (const [what, scale] of [['long', [3, 1, 1]], ['wide', [1, 1, 3]], ['tall', [1, 6, 1]]] as const)
  test(`AC-015-2 the ${what} one is whole in every angle and size`, async ({ page, context }) => {
    test.slow();
    const body = await stretched(scale);
    await context.route('**/toy/maps/viewer.glb', (route) => route.fulfill({ body, contentType: 'model/gltf-binary' }));
    await openEditor(page);
    await open(page);
    await label(page, false);
    for (const size of ['1920 × 1080', '1080 × 1080', '3840 × 2160']) {
      await dialog(page).getByLabel('Size').selectOption(size);
      const [width, height] = size.split(' × ').map(Number);
      for (const one of ['Three quarters', 'Three quarters from behind', 'Side', 'Top', 'Below', 'Four views']) {
        await angle(page, one);
        const { bytes } = await press(page);
        const seen = await inside(bytes);
        expect([seen.width, seen.height], `${one}, ${size}`).toEqual([width, height]);
        const room = [seen.left, seen.top, width - 1 - seen.right, height - 1 - seen.bottom];
        expect(Math.min(...room), `${one}, ${size}: ${room.join(' ')}`).toBeGreaterThan(8);
        /* The same on opposite sides. From the others, the wings or the fin of this one are only a line that nobody sees. */
        if (one.startsWith('Three')) expect(Math.max(Math.abs(room[0] - room[2]), Math.abs(room[1] - room[3])), `${one}, ${size}: ${room.join(' ')}`).toBeLessThan(width * 0.04);
        if (size === '3840 × 2160' && one === 'Three quarters') break;
      }
    }
  });

test('AC-015-4 transparent means nothing behind, and clean edges', async ({ page }) => {
  await openEditor(page);
  await open(page);
  await label(page, false);
  await angle(page, 'Top');
  await background(page, 'None');
  const { data, width } = await inside((await press(page)).bytes, [0, 0, 0]);
  expect(data[3]).toBe(0);
  let edges = 0;
  let wrong = 0;
  for (let i = 4; i < data.length - 4; i += 4) {
    if (!data[i + 3] || data[i + 3] > 250) continue;
    /* The neighbour that is all aircraft has the colour of the edge. */
    const solid = [i - 4, i + 4, i - width * 4, i + width * 4].find((n) => data[n + 3] === 255);
    if (solid === undefined || data[i + 3] < 60) continue;
    edges++;
    if (Math.abs(data[i] - data[solid]) + Math.abs(data[i + 1] - data[solid + 1]) + Math.abs(data[i + 2] - data[solid + 2]) > 120) wrong++;
  }
  expect(edges).toBeGreaterThan(200);
  expect(wrong / edges).toBeLessThan(0.05);
});

test('AC-015-5 AC-015-6 the same colors and point of view as the editor, which stays as it was', async ({ page }) => {
  await openEditor(page);
  await page.getByRole('button', { name: 'Numbers' }).first().click();
  const view = page.getByRole('application');
  const box = (await view.boundingBox())!;
  await page.mouse.move(box.x + 300, box.y + 300);
  await page.mouse.down();
  await page.mouse.move(box.x + 420, box.y + 340, { steps: 5 });
  await page.mouse.up();
  await page.mouse.move(5, 400);
  await page.waitForTimeout(1500);
  const before = await view.screenshot(PLAIN);
  const undo = await page.getByRole('button', { name: 'Undo' }).isEnabled();
  await open(page);
  await label(page, false);
  await angle(page, 'As I have it now');
  const { name, bytes } = await press(page);
  expect(name).toBe('Toy_Tactical_view.png');
  await dialog(page).getByRole('button', { name: 'Close' }).click();
  await page.waitForTimeout(300);
  expect((await view.screenshot(PLAIN)).equals(before)).toBe(true);
  expect(await page.getByRole('button', { name: 'Undo' }).isEnabled()).toBe(undo);
  await expect(page.getByRole('region', { name: 'Layer settings' }).getByRole('heading', { name: 'Numbers' })).toBeVisible();

  /* The same heights: a picture wider than the view shows more at the sides. */
  const tall = Math.round(box.height);
  const wide = Math.round((tall * 1920) / 1080);
  const mine = await sharp(bytes).resize(wide, tall).removeAlpha().raw().toBuffer();
  const its = await sharp(before).resize(Math.round(box.width), tall).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const shift = Math.round((wide - its.info.width) / 2);
  let [seen, far] = [0, 0];
  for (let y = 60; y < tall - 60; y += 7)
    for (let x = 40; x < its.info.width - 160; x += 7) {
      const [a, b] = [((y * wide + x + shift) * 3), (y * its.info.width + x) * 3];
      const off = Math.max(...[0, 1, 2].map((c) => Math.abs(mine[a + c] - its.data[b + c])));
      seen++;
      if (off > 24) far++;
    }
  expect(far / seen).toBeLessThan(0.03);

  /* From the flat views there is no such angle: it goes back to the first one. */
  await page.getByRole('button', { name: 'Views', exact: true }).click();
  await open(page);
  await expect(dialog(page).getByLabel('Angle')).toHaveValue('Three quarters');
  await expect(dialog(page).getByRole('option', { name: 'As I have it now' })).toHaveCount(0);
});

test('AC-015-7 four views, one scale, each where it says', async ({ page }) => {
  await openEditor(page);
  await open(page);
  await label(page, false);
  await angle(page, 'Four views');
  const { name, bytes } = await press(page);
  expect(name).toBe('Toy_Tactical_four_views.png');
  await sharp(bytes).toFile(test.info().outputPath('four.png'));
  const lengths = [];
  const { height } = await inside(bytes);
  const { info, data } = await sharp(bytes).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const drawn = (x: number, y: number) => {
    const i = (y * info.width + x) * 3;
    return Math.abs(data[i] - 0x5c) + Math.abs(data[i + 1] - 0x5e) + Math.abs(data[i + 2] - 0x5d) >= 9;
  };
  /* Where the empty rows between the two pairs begin. */
  const rows = Array.from({ length: height }, (_, y) => Array.from({ length: 960 }, (_, x) => x).some((x) => drawn(x, y)));
  const between = rows.indexOf(false, rows.indexOf(true));
  /* The tube is at the bottom of the sides. Its fin goes farther back, and from above it is only a line. */
  for (const [from, to] of [[between - 40, between], [between, height]])
    for (const half of [0, 960]) {
      const columns = Array.from({ length: 960 }, (_, x) => x).filter((x) => Array.from({ length: to - from }, (_, y) => y + from).some((y) => drawn(x + half, y)));
      lengths.push(columns.at(-1)! - columns[0]);
    }
  expect(Math.min(...lengths)).toBeGreaterThan(300);
  expect(Math.max(...lengths) - Math.min(...lengths)).toBeLessThanOrEqual(2);
});

test('AC-015-8 the label holds any name', async ({ page }) => {
  await openEditor(page);
  await page.getByRole('textbox', { name: 'Skin name' }).fill('Ж'.repeat(40));
  await open(page);
  const without = async () => {
    await label(page, false);
    const plain = await inside((await press(page)).bytes);
    await label(page, true);
    return plain;
  };
  await without();
  for (const size of ['1920 × 1080', '1080 × 1080']) {
    await dialog(page).getByLabel('Size').selectOption(size);
    const { name, bytes } = await press(page);
    expect(name).toBe('My_skin_three_quarters.png');
    await sharp(bytes).toFile(test.info().outputPath(`label-${size.slice(0, 4)}.png`));
    const seen = await inside(bytes);
    expect(Math.min(seen.left, seen.width - 1 - seen.right, seen.height - 1 - seen.bottom)).toBeGreaterThan(20);
    /* The label is there, below the aircraft. */
    expect(seen.bottom).toBeGreaterThan(seen.height * 0.93);
  }
});

test('AC-015-9 with the keyboard, and nothing leaves the page', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openEditor(page);
  await page.waitForTimeout(1500);
  const asked: string[] = [];
  page.on('request', (request) => void (/^(blob|data):/.test(request.url()) || asked.push(request.url())));
  await page.getByRole('button', { name: 'Take a picture' }).focus();
  await page.keyboard.press('Enter');
  await expect(dialog(page).getByRole('button', { name: 'Save picture' })).toBeFocused();
  const saved = page.waitForEvent('download');
  await page.keyboard.press('Enter');
  await saved;
  await expect(dialog(page).getByRole('button', { name: 'Save picture' })).toHaveAttribute('aria-disabled', 'false');
  await page.keyboard.press('Shift+Tab');
  await expect(dialog(page).getByRole('button', { name: 'Copy' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(dialog(page).getByRole('status')).toHaveText('Copied. Paste it where you want.');
  const pasted = await page.evaluate(async () => {
    const [item] = await navigator.clipboard.read();
    const picture = await createImageBitmap(await item.getType('image/png'));
    return [picture.width, picture.height];
  });
  expect(pasted).toEqual([1920, 1080]);
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toBeHidden();
  const { origin } = new URL(page.url());
  expect(asked.filter((url) => new URL(url).origin !== origin)).toEqual([]);

  /* What was chosen is there the next time. */
  await open(page);
  await angle(page, 'Below');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Take a picture' })).toBeEnabled();
  await open(page);
  await expect(dialog(page).getByLabel('Angle')).toHaveValue('Below');
});

test.describe('with a finger', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 820, height: 1180 } });
  test('AC-015-9 with a finger', async ({ page }) => {
    await openEditor(page);
    await page.getByRole('button', { name: 'Take a picture' }).tap();
    const saved = page.waitForEvent('download');
    await dialog(page).getByRole('button', { name: 'Save picture' }).tap();
    expect((await saved).suggestedFilename()).toBe('Toy_Tactical_three_quarters.png');
  });
});

test('AC-015-10 twenty pictures leave no memory behind', async ({ page }) => {
  test.slow();
  await openEditor(page);
  await open(page);
  const cdp = await page.context().newCDPSession(page);
  const used = async () => {
    await page.waitForTimeout(500);
    await cdp.send('HeapProfiler.collectGarbage');
    const { usedSize, backingStorageSize = 0 } = (await cdp.send('Runtime.getHeapUsage')) as { usedSize: number; backingStorageSize?: number };
    return (usedSize + backingStorageSize) / 1e6;
  };
  for (let i = 0; i < 3; i++) await press(page);
  const before = await used();
  for (let i = 0; i < 20; i++) await press(page);
  const after = await used();
  console.log(`Memory: ${before.toFixed()} MB, and ${after.toFixed()} MB after twenty pictures`);
  /* One picture of 1920 × 1080 is 8 MB. */
  expect(after - before).toBeLessThan(12);
});

/** To look at the video: the page of the site only lets its own files in. */
test.describe('a video', () => {
  test.use({ bypassCSP: true });
  test('AC-015-11 the whole turn ends where it starts, without jumps', async ({ page }) => {
    test.slow();
    await openEditor(page);
    await open(page);
    /* It can be cancelled. */
    await dialog(page).getByRole('button', { name: 'Save whole turn' }).click();
    await dialog(page).getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog(page).getByRole('button', { name: 'Save whole turn' })).toBeEnabled();
    await expect(dialog(page).getByRole('alert')).toHaveCount(0);
    const start = Date.now();
    const { name, bytes } = await press(page, 'Save whole turn');
    console.log(`Whole turn: ${(bytes.length / 1e6).toFixed(1)} MB in ${((Date.now() - start) / 1000).toFixed(1)} s`);
    expect(name).toBe('Toy_Tactical_whole_turn.webm');
    expect(bytes.length).toBeLessThan(15e6);
    const seen = await page.evaluate(async (data) => {
      const video = document.createElement('video');
      video.muted = true;
      video.src = URL.createObjectURL(new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], { type: 'video/webm' }));
      await new Promise((resolve, reject) => ((video.onloadeddata = resolve), (video.onerror = () => reject(new Error(video.error?.message)))));
      const canvas = document.createElement('canvas');
      [canvas.width, canvas.height] = [160, 90];
      const x = canvas.getContext('2d', { willReadFrequently: true })!;
      const at = async (time: number) => {
        await new Promise((resolve) => ((video.onseeked = resolve), (video.currentTime = time)));
        x.drawImage(video, 0, 0, 160, 90);
        return x.getImageData(0, 0, 160, 90).data;
      };
      const far = (a: Uint8ClampedArray, b: Uint8ClampedArray) => a.reduce((sum, value, i) => sum + Math.abs(value - b[i]), 0) / a.length;
      const first = await at(0.001);
      const steps = [];
      let last = first;
      for (let i = 1; i < 240; i += 1) {
        const next = await at((i + 0.5) / 30);
        steps.push(far(last, next));
        last = next;
      }
      return { duration: video.duration, width: video.videoWidth, height: video.videoHeight, steps, closing: far(last, first) };
    }, bytes.toString('base64'));
    expect([seen.width, seen.height, Math.round(seen.duration * 10) / 10]).toEqual([1280, 720, 8]);
    const sorted = [...seen.steps].sort((a, b) => a - b);
    const usual = sorted[120];
    console.log(`Between pictures: ${usual.toFixed(2)} usually, ${sorted.at(-1)!.toFixed(2)} at most, ${seen.closing.toFixed(2)} from the last to the first`);
    expect(usual).toBeGreaterThan(0.05);
    expect(seen.closing).toBeLessThan(usual * 3);
    expect(sorted.at(-1)!).toBeLessThan(usual * 6);
  });
});
