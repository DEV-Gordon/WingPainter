import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { strFromU8, unzipSync } from 'fflate';
import { ES } from '../src/app/language/es';
import { expect, openEditor, painted, test } from './site';
import { TABLETS, walk, wrongForFingers, wrongForMouse } from './walk';

const es = (text: string) => ES[text] ?? text;
const lang = (page: Page) => page.evaluate(() => document.documentElement.lang);
const other = (page: Page) => page.getByRole('banner').getByRole('button', { name: /^(ES, español|EN, English)$/ });

/** All that is seen, and all that is only heard. */
const everyText = (page: Page): Promise<string[]> =>
  page.evaluate(() => {
    const found: string[] = [document.title];
    const top = document.querySelector('dialog[open]') ?? document.body;
    const texts = document.createTreeWalker(top, NodeFilter.SHOW_TEXT);
    for (let node = texts.nextNode(); node; node = texts.nextNode()) if (!node.parentElement?.closest('script, style, noscript') && (node.parentElement?.closest('select') ?? node.parentElement)?.checkVisibility()) found.push(node.textContent ?? '');
    for (const e of top.querySelectorAll('*')) for (const name of ['aria-label', 'aria-description', 'title', 'placeholder', 'alt']) found.push(e.getAttribute(name) ?? '');
    return [...new Set(found.map((text) => text.trim().replace(/\s+/g, ' ')))].filter((text) => /\p{L}{2}/u.test(text));
  });

/** The user, the game and the licences say these. */
const NOT_OURS = [/A name as long as they can be, of 40 ones?/g, /A tip with a very long name(\.png)?/g, /\b[A-Z][\w/-]*-?\d*[A-Z]*(, [A-Z])* and [A-Z]\b/g, /User skin/g, /Jaguar IS/g, /CC BY-SA 3\.0/g];
const ENGLISH = /\b(the|your|you|with|and|is|are|of|for|this|that|to|from|not|it|its|or|all|in|on|by|new|open|save|choose|paint|skin name)\b/i;
/** Words that are the same in both, or that are the name of something. */
const leftIn = (texts: readonly string[]) =>
  texts.filter((text) => {
    const ours = NOT_OURS.reduce((rest, name) => rest.replace(name, ''), text);
    return (ES[text] !== undefined && ES[text] !== text && !Object.values(ES).includes(text)) || ENGLISH.test(ours);
  });

test('AC-022-1 the button changes all the page, and what is being done stays', async ({ page }) => {
  await openEditor(page);
  const layers = page.getByRole('region', { name: /^(Layers|Capas)$/ });
  await layers.getByRole('button', { name: /^Weathering/ }).click();
  await page.getByRole('slider', { name: 'Dirt' }).fill('77');
  await page.getByRole('button', { name: 'Views', exact: true }).click();
  await page.evaluate(() => Object.assign(window, { same: true }));

  await other(page).click();
  await expect(page.getByRole('heading', { name: 'Capas', exact: true })).toBeVisible();
  await expect(layers.getByRole('button', { name: /^Desgaste/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('slider', { name: 'Suciedad' })).toHaveValue('77');
  await expect(page.getByRole('button', { name: 'Vistas', exact: true })).toHaveAttribute('aria-pressed', 'true');
  expect(leftIn(await everyText(page))).toEqual([]);
  await page.getByRole('button', { name: 'Deshacer', exact: true }).click();
  await expect(page.getByRole('slider', { name: 'Suciedad' })).not.toHaveValue('77');

  await other(page).click();
  await expect(page.getByRole('heading', { name: 'Layers', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  await expect(page.getByRole('slider', { name: 'Dirt' })).toHaveValue('77');
  expect(await page.evaluate(() => 'same' in window)).toBe(true);

  for (const address of ['', '#/credits']) {
    await page.goto(address);
    await expect(other(page)).toHaveAccessibleName('ES, español');
  }
});

for (const [locale, first] of [['es-CO', 'es'], ['es', 'es'], ['fr-FR', 'en']] as const)
  test.describe(`a browser in ${locale}`, () => {
    test.use({ locale });

    test(`AC-022-2 starts in ${first}, and then the choice of the user wins`, async ({ page }) => {
      await page.goto('');
      await expect(other(page)).toHaveAccessibleName(first === 'es' ? 'EN, English' : 'ES, español');
      expect(await lang(page)).toBe(first);
      await other(page).click();
      const second = first === 'es' ? 'en' : 'es';
      await expect.poll(() => lang(page)).toBe(second);
      await page.reload();
      await expect(other(page)).toHaveAccessibleName(second === 'es' ? 'EN, English' : 'ES, español');
      expect(await lang(page)).toBe(second);
    });
  });

test.describe('in Spanish', () => {
  test.use({ locale: 'es-CO' });

  test('AC-022-4 nothing is left in English, on the screen or for who only hears it', async ({ page }) => {
    const missing: string[] = [];
    page.on('console', (message) => void (message.text().startsWith('No translation') && missing.push(message.text())));
    const see = async (name: string) => expect.soft(leftIn(await everyText(page)), name).toEqual([]);
    await walk(page, see, es);
    await page.goto('#/credits');
    await expect(page.getByRole('heading', { name: 'Créditos y licencias' })).toBeVisible();
    await see('credits');
    await expect(page).toHaveTitle('Créditos y licencias, WingPainter');
    await openEditor(page, 'toy', es);
    await page.getByRole('button', { name: 'Añadir', exact: true }).click();
    await page.getByRole('button', { name: 'Skin de tu juego', exact: true }).click();
    await see('before a skin of the game');
    await page.getByRole('button', { name: 'Entiendo' }).click();
    await see('a skin of the game');
    expect(missing).toEqual([]);
  });

  for (const viewport of TABLETS) {
    const size = `${viewport.width} × ${viewport.height}`;

    test.describe(`a tablet of ${size}`, () => {
      test.use({ viewport, hasTouch: true, isMobile: true });
      test('AC-022-5 AC-023-14 nothing is cut, and fingers can hit everything', async ({ page }) => {
        await walk(page, async (name) => expect.soft(await wrongForFingers(page), name).toEqual([]), es);
      });
    });

    test(`AC-022-5 with a mouse nothing is cut at ${size}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await walk(page, async (name) => expect.soft(await wrongForMouse(page), name).toEqual([]), es);
    });
  }
});

test('AC-022-6 the project file and the skin are the same in both languages', async ({ page }) => {
  await openEditor(page);
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByRole('button', { name: 'Paint layer', exact: true }).click();
  const files = async (say: (text: string) => string) => {
    const whole = async (press: () => Promise<void>) => {
      const file = page.waitForEvent('download');
      await press();
      const inside = unzipSync(await readFile(await (await file).path()));
      return { name: (await file).suggestedFilename(), inside: Object.fromEntries(Object.entries(inside).map(([name, bytes]) => [name, Buffer.from(bytes).toString('base64')])) };
    };
    const project = await whole(() => page.keyboard.press('Control+s'));
    const skin = await whole(() => page.keyboard.press('Control+e'));
    await expect(page.getByRole('button', { name: say('Download again') })).toBeVisible();
    await page.keyboard.press('Escape');
    return { project, skin };
  };
  const english = await files((text) => text);
  await other(page).click();
  await expect(page.getByRole('region', { name: 'Capas' }).getByRole('button', { name: /^Pintura 1/ })).toBeVisible();
  const spanish = await files(es);
  expect(spanish.project).toEqual(english.project);
  expect(spanish.skin.name).toBe(english.skin.name);
  expect(Object.keys(spanish.skin.inside)).toEqual(Object.keys(english.skin.inside));
  for (const [name, bytes] of Object.entries(spanish.skin.inside)) expect(bytes === english.skin.inside[name], name).toBe(true);
  const { layers, name } = JSON.parse(strFromU8(Buffer.from(spanish.project.inside['project.json'], 'base64'))) as { layers: { kind: string; name?: string }[]; name: string };
  expect(layers.find(({ kind }) => kind === 'paint')?.name).toBe('Paint 1');
  expect(name).toMatch(/^Toy /);

  /* What was made in Spanish opens the same without it. */
  await page.reload();
  await painted(page, es);
  await other(page).click();
  await expect(page.getByRole('region', { name: 'Layers' }).getByRole('button', { name: /^Paint 1/ })).toBeVisible();
});
