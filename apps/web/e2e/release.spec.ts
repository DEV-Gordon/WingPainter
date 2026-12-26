import { readFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import { type AddressInfo } from 'node:net';
import { extname, join, normalize } from 'node:path';
import { gzipSync } from 'node:zlib';
import { unzipSync } from 'fflate';
import sharp from 'sharp';
import { addLayers, expect, openEditor, painted, showAircraft, test } from './site';
import { toyFiles } from './toy-files';

const FOLDER = '/WingPainter/';
const TYPES: Readonly<Record<string, string>> = { '.css': 'text/css', '.html': 'text/html', '.js': 'text/javascript', '.txt': 'text/plain', '.webp': 'image/webp', '.woff2': 'font/woff2' };

/** The invented aircraft, with one more variant that has a sheet of its own: the screen never asks for it. */
const withLateSheet = async () => {
  const files = new Map(await toyFiles);
  const toy = JSON.parse(String(files.get('toy/platform.json')!.body)) as { variants: { id: string; name: string; textures: { map: string; file: string }[] }[] };
  const [first] = toy.variants;
  const textures = first.textures.map((texture, i) => (i ? texture : { ...texture, map: 'sheet-late' }));
  toy.variants.push({ ...first, id: `${first.id}-late`, name: 'Late', textures });
  files.set('toy/platform.json', { body: JSON.stringify(toy), contentType: 'application/json' });
  files.set('toy/maps/sheet-late.webp', files.get('toy/maps/sheet.webp')!);
  return files;
};

/** The build in a folder of a domain, as GitHub Pages has it. `aircraft` adds the invented one. */
const publish = async (aircraft: boolean) => {
  const sent: { readonly path: string; readonly body: Buffer }[] = [];
  const toy = await withLateSheet();
  const server: Server = createServer(async (request, response) => {
    const path = normalize(decodeURIComponent(new URL(request.url!, 'http://localhost').pathname));
    const file = path === FOLDER ? 'index.html' : path.slice(FOLDER.length);
    const invented = aircraft && file.startsWith('platforms/') ? toy.get(file.slice('platforms/'.length)) : undefined;
    try {
      if (!path.startsWith(FOLDER)) throw new Error('Outside the folder.');
      let body = invented ? Buffer.from(invented.body) : await readFile(join('dist/web', file));
      if (aircraft && file === 'index.html') body = Buffer.from(body.toString().replace('<html ', '<html data-aircraft="platforms/" '));
      sent.push({ path: file, body });
      response.writeHead(200, { 'content-type': invented?.contentType ?? TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' }).end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise<void>((resolve) => server.listen(0, resolve));
  return {
    site: `http://localhost:${(server.address() as AddressInfo).port}${FOLDER}`,
    sent,
    stop: () => new Promise<void>((resolve) => {
      server.close(() => resolve());
      server.closeAllConnections();
    }),
  };
};

test.describe('the published site', () => {
  test.use({ serviceWorkers: 'allow' });
  test.beforeEach(({ context }) => context.unrouteAll());

  test('AC-010-1 AC-012-9 it holds no aircraft, and still opens with the whole catalogue', async ({ page, errors }) => {
    const { site, sent, stop } = await publish(false);
    await page.goto(site);
    await expect(page.getByRole('status')).toHaveText('405 aircraft');
    await expect(page.getByRole('button', { name: 'Find my War Thunder' })).toBeVisible();
    expect(sent.filter(({ path }) => path.includes('platforms'))).toEqual([]);
    expect(errors).toEqual([]);
    await stop();
  });

  test('AC-010-6 it has its icon, and the card that its page promises', async ({ page, request }) => {
    const { site, stop } = await publish(false);
    await page.goto(site);
    const pictureAt = async (address: string) => sharp(await (await request.get(address)).body()).metadata();
    const whole = (href: string | null) => new URL(href!, site).href;
    expect((await pictureAt(whole(await page.locator('link[rel=icon]').getAttribute('href')))).format).toBe('svg');
    expect(await pictureAt(whole(await page.locator('link[rel=apple-touch-icon]').getAttribute('href')))).toMatchObject({ width: 180, height: 180 });
    const [home, card] = await Promise.all(['og:url', 'og:image'].map((name) => page.locator(`meta[property="${name}"]`).getAttribute('content')));
    expect(card!.startsWith(home!)).toBe(true);
    expect(await pictureAt(site + card!.slice(home!.length))).toMatchObject({ width: 1200, height: 630, format: 'png' });
    await stop();
  });

  test('AC-010-2 without a network, the editor still paints and downloads, and the site opens again', async ({ page, context, errors }) => {
    const { site, sent, stop } = await publish(true);
    await page.goto(`${site}#/editor/toy`);
    await painted(page);
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
      while (!navigator.serviceWorker.controller) await new Promise((resolve) => setTimeout(resolve, 50));
    });
    await expect.poll(() => ['sheet-late', 'outlines', 'outlines-2'].filter((name) => !sent.some(({ path }) => path === `platforms/toy/maps/${name}.webp`))).toEqual([]);
    /* The last bytes, on their way to the page. */
    await page.waitForTimeout(1000);
    await context.setOffline(true);
    await stop();

    const settings = page.getByRole('region', { name: 'Layer settings' });
    await addLayers(page, ['Numbers', 'Camouflage']);
    await settings.getByRole('group', { name: 'Schemes', exact: true }).getByRole('button').nth(1).click();
    await page.getByRole('region', { name: 'Layers' }).getByRole('button', { name: /^Numbers/ }).click();
    await settings.getByRole('button', { name: 'Script' }).click();
    await expect.poll(() => page.evaluate(() => document.fonts.check("40px 'WP Yellowtail'"))).toBe(true);
    await page.getByRole('button', { name: 'Add', exact: true }).click();
    await page.getByRole('button', { name: 'Paint layer', exact: true }).click();
    const view = (await page.getByRole('application').boundingBox())!;
    await page.mouse.move(view.x + view.width * 0.4, view.y + view.height * 0.5);
    await page.mouse.down();
    await page.mouse.move(view.x + view.width * 0.6, view.y + view.height * 0.5, { steps: 6 });
    await page.mouse.up();
    await expect(page.getByRole('button', { name: /^Paint 1/ })).toContainText('Free painting');

    await page.getByRole('banner').getByLabel('Skin name').fill('No network');
    await page.getByRole('button', { name: 'Texture', exact: true }).click();
    /* Twice: nothing it needs is used up. */
    for (let i = 0; i < 2; i++) {
      const file = page.waitForEvent('download');
      await page.keyboard.press('Control+e');
      const dialog = page.getByRole('dialog');
      if (!i) await dialog.getByRole('checkbox', { name: /Late/ }).check();
      await dialog.getByRole('button', { name: 'Download', exact: true }).click();
      const files = unzipSync(await readFile(await (await file).path()));
      expect(Object.keys(files).filter((name) => name.endsWith('.tga'))).toHaveLength(4);
      await page.keyboard.press('Escape');
    }
    const project = page.waitForEvent('download');
    await page.keyboard.press('Control+s');
    await (await project).path();
    expect(errors).toEqual([]);

    await page.goto('about:blank');
    await page.goto(site);
    await expect(page.getByRole('button', { name: /^No network/ })).toBeVisible();
    await showAircraft(page);
    await expect(page.getByRole('status')).toHaveText('405 aircraft');
    /* The aircraft are not part of the site. */
    errors.length = 0;
  });

  test('AC-010-3 nothing is asked of any other site, and the policy would stop it', async ({ page, context, errors }) => {
    const { site, stop } = await publish(true);
    const asked = new Set<string>();
    context.on('request', (request) => asked.add(new URL(request.url()).origin));
    const { origin } = new URL(site);
    await page.goto(site);
    await expect(page.getByRole('status')).toContainText(/aircraft|skin/);
    await page.getByRole('link', { name: 'Credits and licences' }).click();
    await expect(page.getByRole('heading', { name: 'Credits and licences' })).toBeVisible();
    await page.goto(`${site}#/editor/toy`);
    await painted(page);
    await addLayers(page);
    for (const name of [/^Weathering/, /^Base/, /^Numbers/]) await page.getByRole('region', { name: 'Layers' }).getByRole('button', { name }).click();
    for (const mode of ['Views', 'Texture']) await page.getByRole('button', { name: mode, exact: true }).click();
    await page.getByRole('banner').getByLabel('Skin name').fill('Alone');
    const file = page.waitForEvent('download');
    await page.keyboard.press('Control+e');
    await page.getByRole('dialog').getByRole('button', { name: 'Download', exact: true }).click();
    await (await file).path();
    expect([...asked].filter((from) => from !== origin && from !== 'null')).toEqual([]);
    expect(errors).toEqual([]);

    const blocked = await page.evaluate(async () => {
      const failed = (work: Promise<unknown>) => work.then(() => false, () => true);
      const script = document.createElement('script');
      script.textContent = 'window.intruder = true';
      document.head.append(script);
      return [await failed(fetch('https://example.com/')), await failed(new Promise((resolve, reject) => {
        const picture = new Image();
        picture.onload = resolve;
        picture.onerror = reject;
        picture.src = 'https://example.com/a.png';
      })), !('intruder' in window)];
    });
    expect(blocked).toEqual([true, true, true]);
    expect(errors.splice(0).every((error) => /Content Security Policy|example\.com/.test(error))).toBe(true);
    await stop();
  });

  test('the first screen takes less than 350 KB of code, and the list does not wait for Three.js', async ({ page, errors }) => {
    const { site, sent, stop } = await publish(false);
    let letItCome = () => {};
    const held = new Promise<void>((resolve) => (letItCome = resolve));
    await page.route('**/cover/su-25.glb', async (route) => {
      await held;
      await route.continue();
    });
    const three = () => sent.some(({ path, body }) => path.endsWith('.js') && body.includes('WebGLRenderer'));
    await page.goto(site);
    await expect(page.getByRole('status')).toContainText(/aircraft|skin/);
    await page.waitForTimeout(1000);
    expect(three()).toBe(false);
    letItCome();
    await expect(page.getByRole('application', { name: /^Our own Su-25/ })).toBeVisible();
    expect(three()).toBe(true);
    /* With Three.js and all. */
    const code = sent.filter(({ path }) => path.endsWith('.js'));
    const weight = code.reduce((sum, { body }) => sum + gzipSync(body).length, 0) / 1024;
    console.log(`First screen: ${weight.toFixed(0)} KB of code, compressed`);
    expect(weight).toBeLessThan(350);
    errors.length = 0;
    await stop();
  });
});

test('the credits: every licence is there, and the page fits', async ({ page, request, baseURL }) => {
  await page.goto('');
  await page.getByRole('link', { name: 'Credits and licences' }).click();
  await expect(page).toHaveTitle(/Credits and licences/);
  const links = await page.getByRole('main').getByRole('link').evaluateAll((all) => all.map((link) => (link as HTMLAnchorElement).href));
  const ours = links.filter((link) => link.startsWith(baseURL!));
  expect(ours.length).toBeGreaterThan(12);
  for (const link of ours) expect((await request.get(link)).status(), link).toBe(200);
  expect(await (await request.get(`${baseURL}licences/gpl-3.0.txt`)).text()).toContain('GNU GENERAL PUBLIC LICENSE');
  expect(links).toContain('https://github.com/DEV-Gordon/WingPainter');
  await page.getByRole('link', { name: 'WingPainter', exact: true }).click();
  await openEditor(page);
});
