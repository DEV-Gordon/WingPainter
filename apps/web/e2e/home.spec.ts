import { readFileSync } from 'node:fs';
import type { Layer } from '@wingpainter/engine';
import { expect, keep, kept, painted, projectOf, test } from './site';

const row = (name: string) => ({ name: new RegExp(`^${name}`) });

test('AC-002-1 from the first screen to a turning aircraft in two clicks', async ({ page }) => {
  await page.goto('');
  await page.getByRole('button', row('B-52')).click();
  await page.getByRole('link', { name: 'Start painting' }).click();
  await painted(page);
  const view = page.getByRole('application');
  const before = await view.screenshot();
  await view.dragTo(view, { sourcePosition: { x: 300, y: 300 }, targetPosition: { x: 500, y: 320 } });
  await page.waitForTimeout(200);
  expect(Buffer.compare(before, await view.screenshot())).not.toBe(0);
});

test('AC-002-7 filters and search', async ({ page }) => {
  await page.goto('');
  await expect(page.getByRole('status')).toHaveText('159 models, 405 aircraft');
  const catalog = JSON.parse(readFileSync('data/catalog.json', 'utf8')) as { platforms: { aircraft: { country: string; rank: number }[] }[] };
  const matches = catalog.platforms.map((p) => p.aircraft.filter((a) => a.country === 'USA' && a.rank === 8).length).filter(Boolean);
  await page.getByLabel('Country').selectOption('USA');
  await page.getByLabel('Rank').selectOption('Rank VIII');
  await expect(page.getByRole('status')).toHaveText(`${matches.length} models, ${matches.reduce((a, b) => a + b)} aircraft`);
  await page.getByLabel('Search aircraft').fill('fa18c');
  await expect(page.getByRole('button', row('F/A-18 Hornet, single seat'))).toBeVisible();
  await page.getByLabel('Search aircraft').fill('zeppelin');
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(page.getByRole('status')).toHaveText('159 models, 405 aircraft');
});

test('an aircraft that is not there asks for the game, and cannot be painted', async ({ page }) => {
  await page.goto('');
  await page.getByRole('button', row('F-15A')).click();
  await expect(page.getByRole('button', { name: 'Find my War Thunder' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Start painting|Continue/ })).toHaveCount(0);
});

test('without aircraft, the catalogue still opens', async ({ page, context, errors }) => {
  await context.route('**/platforms/index.json', (route) => route.fulfill({ status: 404, body: '' }));
  await page.goto('');
  await expect(page.getByRole('status')).toHaveText('159 models, 405 aircraft');
  /* The browser itself reports the missing file. */
  expect(errors.splice(0).every((error) => error.includes('404'))).toBe(true);
});

const picture = (...sources: string[]): Layer => ({ kind: 'marks', id: 'marks', items: sources.map((source, i) => ({ id: `m${i}`, places: [], image: { source: `file:${source}`, shape: 'Original' } })) });

test('AC-002-8 deleting a skin leaves the others, and an image both used', async ({ page }) => {
  await keep(page, [projectOf('other', 'su-25', 'Other', [picture('shared')]), projectOf('mine', 'toy', 'Red Devil', [picture('shared', 'only-mine')])], ['shared', 'only-mine']);
  await page.getByRole('button', row('B-52')).click();
  await expect(page.getByRole('link', { name: 'Continue Red Devil' })).toBeVisible();
  await page.getByRole('button', { name: 'Delete Red Devil' }).click();
  await page.getByRole('button', { name: 'Keep it' }).click();
  expect(await kept(page)).toEqual({ skins: ['mine', 'other'], images: ['only-mine', 'shared'] });
  await page.getByRole('button', { name: 'Delete Red Devil' }).click();
  await page.getByRole('button', { name: 'Delete skin' }).click();
  await expect(page.getByRole('link', { name: 'Start painting' })).toBeVisible();
  expect(await kept(page)).toEqual({ skins: ['other'], images: ['shared'] });
});

test('a named skin is there to continue', async ({ page }) => {
  await page.goto('#/editor/toy');
  await painted(page);
  await page.getByRole('banner').getByLabel('Skin name').fill('Night Owl');
  await page.getByRole('link', { name: 'WingPainter' }).click();
  await page.getByRole('button', row('B-52')).click();
  await page.getByRole('link', { name: 'Continue Night Owl' }).click();
  await expect(page.getByRole('banner').getByLabel('Skin name')).toHaveValue('Night Owl');
  expect((await kept(page)).skins).toHaveLength(1);
});

test('AC-002-6 light and dark match the design, and the choice is remembered', async ({ page }) => {
  const tokens = [...readFileSync('docs/design.md', 'utf8').matchAll(/^\| (`--.+?) \| (.+?) \| (.+?) \|/gm)].flatMap(([, names, dark, light]) => {
    const list = (text: string) => [...text.matchAll(/`(.+?)`/g)].map((m) => m[1]);
    return list(names).map((name, i) => ({ name, dark: list(dark)[i], light: list(light)[i] }));
  });
  expect(tokens.length).toBeGreaterThan(15);
  const shown = () => page.evaluate((names) => names.map((name) => getComputedStyle(document.documentElement).getPropertyValue(name)), tokens.map((t) => t.name));
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('');
  expect(await shown()).toEqual(tokens.map((t) => t.dark));
  await page.getByRole('button', { name: 'Switch to light' }).click();
  expect(await shown()).toEqual(tokens.map((t) => t.light));
  await page.reload();
  expect(await shown()).toEqual(tokens.map((t) => t.light));
  await expect(page.getByRole('button', { name: 'Switch to dark' })).toBeVisible();
});
