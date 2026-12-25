import type { Locator, Page } from '@playwright/test';
import type { Mark, Project } from '@wingpainter/engine';
import sharp from 'sharp';
import { expect, kept, openEditor, painted, pixelsOf, test } from './site';

const MAGENTA = '#ff00ff';
const magenta = (r: number, g: number, b: number) => r > 110 && b > 110 && g < 90;
const layer = (page: Page, name: RegExp) => page.getByRole('region', { name: 'Layers' }).getByRole('button', { name }).first().click();
const mode = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
const view = (page: Page, name: string) => page.getByRole('application', { name: new RegExp(`${name} view`) });
const list = (page: Page) => page.getByRole('list', { name: 'Images and texts' }).getByRole('listitem');
const png = (width: number, height: number, color = MAGENTA) => sharp({ create: { width, height, channels: 3, background: color } }).png().toBuffer();
const addFile = (page: Page, name: string, buffer: Buffer) => page.getByLabel('Add images').setInputFiles({ name, mimeType: 'image/png', buffer });

/** Nothing but the marks shows its colour. */
const plain = async (page: Page) => {
  await openEditor(page);
  await page.getByRole('button', { name: 'Hide Camouflage' }).click();
};

/** The skin as the browser keeps it. */
const saved = async (page: Page): Promise<Project> => {
  await page.waitForTimeout(600);
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve) => {
      const request = indexedDB.open('wingpainter');
      request.onsuccess = () => resolve(request.result);
    });
    const rows = await new Promise<{ project: Project }[]>((resolve) => {
      const request = db.transaction('skins').objectStore('skins').getAll();
      request.onsuccess = () => resolve(request.result);
    });
    db.close();
    return rows[0].project;
  });
};
const marksOf = (project: Project): readonly Mark[] => project.layers.flatMap((l) => (l.kind === 'marks' ? l.items : []));
const numbersOf = (project: Project) => project.layers.find((l) => l.kind === 'numbers')!;

/** The box around the pixels that pass, and what is in it, on a grid. */
const inkOf = async (locator: Locator) => {
  const { data, info } = await sharp(await locator.screenshot()).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const on = (x: number, y: number) => magenta(...([0, 1, 2].map((c) => data[(y * info.width + x) * 3 + c]) as [number, number, number]));
  let [left, top, right, bottom] = [Infinity, Infinity, -1, -1];
  for (let y = 0; y < info.height; y++)
    for (let x = 0; x < info.width; x++)
      if (on(x, y)) [left, top, right, bottom] = [Math.min(left, x), Math.min(top, y), Math.max(right, x), Math.max(bottom, y)];
  const width = right - left + 1;
  const height = bottom - top + 1;
  const grid = (columns: number, rows: number) => Array.from({ length: columns * rows }, (_, i) => on(Math.floor(left + (((i % columns) + 0.5) / columns) * width), Math.floor(top + ((Math.floor(i / columns) + 0.5) / rows) * height)));
  return { width, height, grid };
};

test('AC-005-1 a number reads correctly on both sides of the nose', async ({ page }) => {
  await plain(page);
  await layer(page, /^Numbers/);
  await page.getByLabel('Text', { exact: true }).fill('F4');
  await page.getByLabel('Color', { exact: true }).fill(MAGENTA);
  await page.keyboard.press('Escape');
  await mode(page, 'Views');
  const readings: boolean[][] = [];
  for (const side of ['left', 'right']) {
    await page.getByRole('button', { name: `Enlarge the ${side} view` }).click();
    await expect.poll(async () => (await pixelsOf(view(page, side))).where(magenta).count).toBeGreaterThan(200);
    readings.push((await inkOf(view(page, side))).grid(12, 10));
    await page.getByRole('button', { name: 'Show the four views' }).click();
  }
  const [left, right] = readings;
  const mirrored = right.map((_, i) => right[Math.floor(i / 12) * 12 + 11 - (i % 12)]);
  const alike = (a: boolean[], b: boolean[]) => a.filter((on, i) => on === b[i]).length / a.length;
  expect(alike(left, right)).toBeGreaterThan(0.85);
  expect(alike(left, mirrored)).toBeLessThan(0.75);
});

test('AC-005-6 a photo of 4 : 1 and a text of six lines keep their proportions', async ({ page }) => {
  await plain(page);
  await layer(page, /^Images/);
  await addFile(page, 'long.png', await png(1200, 300));
  await expect(list(page)).toHaveCount(1);
  await page.keyboard.press('Escape');
  await mode(page, 'Views');
  const top = view(page, 'top');
  await page.getByLabel('Put it on both sides').waitFor({ state: 'detached' });
  await expect.poll(async () => (await pixelsOf(top)).where(magenta).count).toBeGreaterThan(200);
  /* Across the wing: long from top to bottom of the view. */
  await page.getByRole('button', { name: 'Enlarge the top view' }).click();
  await page.getByRole('button', { name: 'Wing tops', exact: true }).click();
  await page.getByLabel('Put it on both sides').uncheck();
  await page.waitForTimeout(700);
  const photo = await inkOf(top);
  expect(photo.height / photo.width).toBeGreaterThan(3.6);
  expect(photo.height / photo.width).toBeLessThan(4.4);

  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('button', { name: 'Add text' }).click();
  await expect(page.getByLabel('Text to paint')).toBeFocused();
  await page.keyboard.type('HHHH\nHHHH\nHHHH\nHHHH\nHHHH\nHHHH\n');
  await expect(page.getByLabel('Text to paint')).toHaveValue('HHHH\nHHHH\nHHHH\nHHHH\nHHHH\nHHHH');
  await page.getByLabel('Color', { exact: true }).fill(MAGENTA);
  await page.getByLabel('Put it on both sides').uncheck();
  await page.waitForTimeout(700);
  const text = await inkOf(top);
  const small = await inkOf(list(page).locator('canvas'));
  expect(text.height / text.width / (small.width / small.height)).toBeGreaterThan(0.85);
  expect(text.height / text.width / (small.width / small.height)).toBeLessThan(1.15);
  expect(marksOf(await saved(page))[0].text?.value.split('\n')).toHaveLength(6);
});

test('AC-005-3 a photo of 6000 px does not freeze the page, and what is not an image says so', async ({ page }, info) => {
  await openEditor(page);
  await layer(page, /^Images/);
  const noise = await sharp({ create: { width: 6000, height: 4000, channels: 3, background: '#808080', noise: { type: 'gaussian', mean: 128, sigma: 40 } } }).jpeg({ quality: 85 });
  /* From the disk, as a person would: a buffer reaches the page as one long text, and reading it stops the page. */
  const photo = info.outputPath('photo.jpg');
  await noise.toFile(photo);
  await page.evaluate(() => {
    let last = performance.now();
    const seen = { longest: 0 };
    Object.assign(window, { seen });
    setInterval(() => {
      seen.longest = Math.max(seen.longest, performance.now() - last);
      last = performance.now();
    }, 10);
  });
  await page.getByLabel('Add images').setInputFiles(photo);
  await expect(list(page)).toHaveCount(1);
  await expect(list(page)).toContainText('photo');
  await page.waitForTimeout(500);
  const longest = await page.evaluate(() => (window as unknown as { seen: { longest: number } }).seen.longest);
  console.log(`Photo of 6000 px: longest pause of the page ${longest.toFixed(0)} ms`);
  expect(longest).toBeLessThan(400);
  const size = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve) => {
      const request = indexedDB.open('wingpainter');
      request.onsuccess = () => resolve(request.result);
    });
    const [row] = await new Promise<{ blob: Blob }[]>((resolve) => {
      const request = db.transaction('images').objectStore('images').getAll();
      request.onsuccess = () => resolve(request.result);
    });
    const { width, height } = await createImageBitmap(row.blob);
    return [width, height];
  });
  expect(size).toEqual([768, 512]);

  await addFile(page, 'notes.png', Buffer.from('These are not pixels'));
  await expect(page.getByRole('alert')).toContainText('notes.png is not an image this browser can read');
  await expect(list(page)).toHaveCount(1);
});

test('AC-005-4 Cyrillic is drawn in its font the first time', async ({ page }) => {
  let letItCome = () => {};
  const held = new Promise<void>((resolve) => (letItCome = resolve));
  await page.route('**/russo-cy*', async (route) => {
    await held;
    await route.continue();
  });
  await openEditor(page);
  await layer(page, /^Images/);
  await page.getByRole('button', { name: 'Add text' }).click();
  const picture = () => list(page).locator('canvas').evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());
  const wait = () => page.waitForTimeout(300);
  /* A slow computer takes its time for each picture, so each one is waited for. */
  const blank = await list(page).locator('canvas').evaluate(({ width, height }: HTMLCanvasElement) => Object.assign(document.createElement('canvas'), { width, height }).toDataURL());
  await expect.poll(picture).not.toBe(blank);
  const before = await picture();
  await page.getByLabel('Text to paint').fill('Дон Гордон');
  await expect.poll(picture).not.toBe(before);
  const fallback = await picture();
  await page.getByRole('button', { name: 'Eastern' }).click();
  await wait();
  /* Still waiting for the font: nothing is drawn with another one. */
  expect(await picture()).toBe(fallback);
  letItCome();
  await expect.poll(picture).not.toBe(fallback);
  const first = await picture();
  await page.getByRole('slider', { name: 'Outline' }).fill('30');
  await expect.poll(picture).not.toBe(first);
  await page.getByRole('slider', { name: 'Outline' }).fill('0');
  await expect.poll(picture).toBe(first);
  const widths = await page.evaluate(() => {
    const x = document.createElement('canvas').getContext('2d')!;
    return ["40px 'WP Russo', monospace", '40px monospace'].map((font) => ((x.font = font), x.measureText('Дон Гордон').width));
  });
  expect(widths[0]).not.toBe(widths[1]);
});

test('AC-005-5 images survive closing the browser, and leave with their item', async ({ page, context }) => {
  await plain(page);
  await layer(page, /^Images/);
  await addFile(page, 'badge.png', await png(200, 200));
  await expect(list(page)).toHaveCount(1);
  await page.waitForTimeout(600);
  await page.close();
  const again = await context.newPage();
  await openEditor(again);
  await layer(again, /^Images/);
  await expect(list(again)).toContainText('badge');
  await mode(again, 'Views');
  await expect.poll(async () => (await pixelsOf(view(again, 'top'))).where(magenta).count).toBeGreaterThan(200);
  expect((await kept(again)).images).toHaveLength(1);
  await again.getByRole('button', { name: 'Delete', exact: true }).click();
  await again.getByRole('link', { name: 'WingPainter' }).click();
  await expect.poll(async () => (await kept(again)).images).toEqual([]);
});

test('on the aircraft: click, drag, arrows, Delete and Esc', async ({ page }) => {
  await plain(page);
  await layer(page, /^Images/);
  await addFile(page, 'badge.png', await png(200, 200));
  await mode(page, 'Views');
  await page.getByRole('button', { name: 'Enlarge the top view' }).click();
  const top = view(page, 'top');
  await page.getByRole('slider', { name: 'Size' }).fill('1');
  await expect.poll(async () => (await pixelsOf(top)).where(magenta).count).toBeGreaterThan(200);
  const box = (await top.boundingBox())!;
  /** Middle of the mark of one half of the view: z grows downwards. */
  const middle = async (lower: boolean) => {
    const { data, info } = await sharp(await top.screenshot()).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    let [count, x, y] = [0, 0, 0];
    for (let i = 0; i < data.length; i += 3) {
      const row = Math.floor(i / 3 / info.width);
      if (row > info.height / 2 !== lower || !magenta(data[i], data[i + 1], data[i + 2])) continue;
      count++;
      x += (i / 3) % info.width;
      y += row;
    }
    return { x: box.x + x / count, y: box.y + y / count };
  };
  const place = async () => marksOf(await saved(page))[0].places[0];
  const before = await place();

  /* The copy follows the hand, and the original moves as its mirror. */
  const copy = await middle(false);
  const still = await place();
  await page.mouse.move(copy.x, copy.y);
  await page.mouse.down();
  await page.mouse.move(copy.x + 30, copy.y - 20, { steps: 5 });
  await page.mouse.up();
  /* However many moves it took, the drag is one step of the history. */
  const dragged = await place();
  expect(dragged).not.toEqual(still);
  await page.keyboard.press('Control+z');
  expect(await place()).toEqual(still);
  await page.keyboard.press('Control+y');
  expect(await place()).toEqual(dragged);
  await page.waitForTimeout(500);
  const moved = await middle(false);
  expect(Math.abs(moved.x - copy.x - 30)).toBeLessThan(5);
  expect(Math.abs(moved.y - copy.y + 20)).toBeLessThan(5);
  const after = await place();
  expect(after.x).toBeGreaterThan(before.x + 0.1);
  expect(after.z).toBeGreaterThan(before.z + 0.1);

  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Shift+ArrowRight');
  const nudged = await place();
  expect(nudged.x - after.x).toBeCloseTo(0.02);
  expect(nudged.z - after.z).toBeCloseTo(0.1);

  /* Esc lets go; a click takes it again. */
  await page.keyboard.press('Escape');
  await expect(page.getByRole('slider', { name: 'Size' })).toHaveCount(0);
  const now = await middle(true);
  await page.mouse.click(now.x, now.y);
  await expect(page.getByRole('slider', { name: 'Size' })).toBeVisible();
  expect(await place()).toEqual(nudged);
  await page.keyboard.press('Delete');
  expect(marksOf(await saved(page))[0].places).toEqual([]);

  /* Placed with a click, and not while it only drags the view. */
  await page.getByRole('button', { name: 'Place freely' }).click();
  await page.mouse.click(now.x, now.y);
  await expect(page.getByRole('heading', { name: 'Free 1' })).toBeVisible();
  const free = await place();
  expect(free.axis).toBe('top');
  expect(Math.abs(free.z - nudged.z)).toBeLessThan(0.2);
  await page.getByRole('button', { name: 'Place freely' }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Place freely' })).toHaveAttribute('aria-pressed', 'false');
});

test('the list: samples, order, copies, eye, replace, and files dropped on it', async ({ page }) => {
  await openEditor(page);
  await layer(page, /^Images/);
  for (const name of ['Roundel', 'Star']) await page.getByRole('button', { name: `Add ${name}` }).click();
  await expect(list(page)).toContainText(['Star', 'Roundel']);
  await expect(list(page).first()).toContainText('Wing tops');
  await page.getByRole('button', { name: 'Move Star down' }).click();
  await expect(list(page)).toContainText(['Roundel', 'Star']);
  await page.getByRole('button', { name: 'Circle' }).click();
  await page.getByRole('slider', { name: 'Border' }).fill('20');
  await page.getByRole('button', { name: 'Duplicate' }).click();
  await expect(list(page)).toContainText(['Roundel', 'Star copy', 'Star']);
  await page.getByLabel('Replace image').setInputFiles({ name: 'mine.png', mimeType: 'image/png', buffer: await png(50, 50) });
  await expect(list(page)).toContainText(['Roundel', 'mine', 'Star']);
  await page.getByRole('button', { name: 'Hide mine' }).click();
  const [, mine, star] = marksOf(await saved(page));
  expect(mine).toMatchObject({ hidden: true, image: { shape: 'Circle', border: 20, source: expect.stringMatching(/^file:/) } });
  expect(star).toMatchObject({ image: { shape: 'Circle', border: 20, source: 'sample:star' } });

  const files = await page.evaluateHandle(async (bytes) => {
    const data = new DataTransfer();
    for (const name of ['one.png', 'two.png']) data.items.add(new File([new Uint8Array(bytes)], name, { type: 'image/png' }));
    return data;
  }, [...(await png(20, 20))]);
  await page.getByText('Samples').dispatchEvent('drop', { dataTransfer: files });
  await expect(list(page)).toContainText(['one', 'two', 'Roundel', 'mine', 'Star']);
});

test('numbers: text, font and outline', async ({ page }) => {
  await openEditor(page);
  await layer(page, /^Numbers/);
  await page.getByLabel('Text', { exact: true }).pressSequentially('1234567890');
  await page.getByRole('button', { name: 'Stencil' }).click();
  await page.getByRole('slider', { name: 'Outline' }).fill('40');
  await page.getByLabel('Outline color').fill('#112233');
  expect(numbersOf(await saved(page))).toMatchObject({ text: expect.stringMatching(/^.{6}$/), font: 'Stencil', outline: 40, edge: '#112233' });
  await painted(page);
});
