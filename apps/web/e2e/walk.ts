import type { Locator, Page } from '@playwright/test';
import sharp from 'sharp';
import { expect, openEditor, openNew, type Say } from './site';

/* All the screens, for what has to be true in every one: sizes, contrast, language. */

export const TABLETS = [
  { width: 1024, height: 768 },
  { width: 820, height: 1180 },
];

/** Every screen that has something of its own, one after another. */
export const walk = async (page: Page, see: (name: string) => Promise<void>, say: Say = (text) => text.split('|')[0]) => {
  const settings = page.getByRole('region', { name: say('Layer settings') });
  const row = (name: string) => page.getByRole('region', { name: say('Layers') }).getByRole('button', { name: new RegExp(`^${name}`) }).first();
  const press = (on: Page | Locator, name: string) => on.getByRole('button', { name: say(name), exact: true });
  const menu = async (name: string, what: string) => {
    await page.getByRole('button', { name: say('More for {}').replace('{}', name), exact: true }).click();
    await press(page.getByRole('group', { name, exact: true }), what).click();
  };
  await page.goto('');
  await expect(page.getByRole('status')).toContainText(/aircraft|skin|aviones/);
  await see('choosing an aircraft');
  await openNew(page, 'toy', say);
  await see('what to start with');
  await openEditor(page, 'toy', say);
  await see('camouflage');
  await press(page, 'Look|ways').click();
  await press(page, 'Same paint on both sides').click();
  await see('the ways to look');
  await press(page, 'Paint').click();
  await page.keyboard.press('Escape');
  await page.keyboard.press('?');
  await see('the keys');
  await page.keyboard.press('Escape');
  await row(say('Camouflage')).click({ button: 'right' });
  await see('the menu of a layer');
  await press(page, 'Show only this layer').filter({ visible: true }).click();
  await see('only one layer');
  await press(page, 'Show all').click();
  await press(page, 'Hide panels').click();
  await see('without the panels');
  await press(page, 'Show panels').click();
  for (const name of ['Base', 'Numbers', 'Weathering', 'Images']) {
    await row(name === 'Images' ? say('Images, text').split(',')[0] : say(name)).click();
    if (name === 'Images') {
      await see('no images');
      await page.getByRole('button', { name: say('Add {}').replace('{}', say('Star')) }).click();
      await see('an image');
      await press(page, 'Add text').click();
    }
    await see(name.toLowerCase());
  }
  await press(page, 'Add').click();
  await see('the menu to add');
  await press(page, 'Paint layer').click();
  await see('painting');
  const drawing = await sharp({ create: { width: 40, height: 40, channels: 3, background: '#ffffff' } }).composite([{ input: { create: { width: 9, height: 30, channels: 3, background: '#000000' } } }]).png().toBuffer();
  await settings.getByLabel(say('Add tip')).setInputFiles({ name: 'A tip with a very long name.png', mimeType: 'image/png', buffer: drawing });
  await expect(settings.getByLabel(say('Turn|tip'))).toBeVisible();
  await see('an own tip');
  await press(page, 'Take a picture').click();
  await expect(page.getByRole('dialog').getByRole('status')).toHaveText('');
  await press(page.getByRole('dialog'), 'Color').click();
  await see('taking a picture');
  await page.keyboard.press('Escape');
  await press(page, 'Views').click();
  await press(settings, 'Fill').click();
  await see('filling');
  await press(settings, 'Shapes').click();
  await press(settings, 'Stripes').click();
  await see('shapes on the aircraft');
  await press(settings, 'Signs').click();
  await press(settings, 'Own text').press('Enter');
  await see('signs');
  await press(settings, 'Draw').click();
  await press(settings, 'Ring').press('Enter');
  await see('drawn shapes');
  await press(page, 'Texture').click();
  await press(page, 'File').click();
  await see('the file menu');
  await page.keyboard.press('Escape');
  await press(page, 'File').click();
  await press(page, 'Report a problem').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await see('a report');
  await page.keyboard.press('Escape');
  await press(page, 'File').click();
  await press(page, 'Quick guide').click();
  await see('the quick guide');
  await press(page, 'Skip').click();
  await press(page, 'Texture').click();
  await press(page, 'How to install').click();
  await see('how to install');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+e');
  await expect(press(page, 'Download again')).toBeVisible();
  await see('downloaded');
  await page.keyboard.press('Escape');
  await page.getByRole('banner').getByLabel(say('Skin name')).fill('A name as long as they can be, of 40 ones');
  await page.getByRole('link', { name: 'WingPainter' }).click();
  await expect(page.getByRole('heading', { name: say('My skins') })).toBeVisible();
  await see('my skins');
  const name = 'A name as long as they can be, of 40 one';
  await page.getByRole('button', { name: say('More for {}').replace('{}', name) }).click();
  await see('what a skin can do');
  await page.keyboard.press('Escape');
  await menu(name, 'Delete');
  await see('deleting a skin');
  await menu(name, 'Rename');
  await see('renaming a skin');
  await press(page.getByRole('group', { name: say('List') }), 'Aircraft').click();
  await expect(page.getByRole('heading', { name: say('Choose an aircraft') })).toBeVisible();
  await see('aircraft with skins');
  await page.goto('#/questions/aircraft');
  await expect(page.locator('details[open]')).toHaveCount(1);
  await see('questions');
};

/** What a finger could not hit, or does not fit. */
export const wrongForFingers = (page: Page): Promise<string[]> =>
  page.evaluate(() => {
    const nameOf = (e: Element) => `${e.tagName.toLowerCase()} "${(e.getAttribute('aria-label') ?? e.textContent ?? '').trim().slice(0, 30)}"`;
    const found: string[] = [];
    const top = document.querySelector('dialog[open]') ?? document.body;
    for (const e of top.querySelectorAll<HTMLElement>('*')) {
      if (!e.checkVisibility({ visibilityProperty: true }) || getComputedStyle(e).clipPath !== 'none') continue;
      const { left, right } = e.getBoundingClientRect();
      if (right > innerWidth + 1 || left < -1) found.push(`${nameOf(e)} is outside`);
      const { display } = getComputedStyle(e);
      /* The name of a file of the user ends in dots, and is whole in its title. */
      const shortened = getComputedStyle(e).textOverflow === 'ellipsis' && !!e.closest('[title]');
      if (e.clientWidth && display !== 'inline' && !shortened && !e.matches('input, select') && e.scrollWidth > e.clientWidth + 1) found.push(`${nameOf(e)} is cut: ${e.scrollWidth} in ${e.clientWidth} px`);
      if (!e.matches('a, button, input, select, textarea')) continue;
      /* An input is hit anywhere on its label. */
      const target = (e.closest('label') ?? e).getBoundingClientRect();
      if (target.width < 36 || target.height < 36) found.push(`${nameOf(e)} is small: ${target.width.toFixed()} × ${target.height.toFixed()}`);
    }
    const { scrollHeight, scrollWidth } = document.documentElement;
    if (scrollHeight > innerHeight || scrollWidth > innerWidth) found.push('the page scrolls');
    return [...new Set(found)];
  });

/** What does not fit, with a mouse. */
export const wrongForMouse = (page: Page): Promise<string[]> =>
  page.evaluate(() => {
    const cut = [...document.querySelectorAll<HTMLElement>('body *')]
      .filter((e) => e.checkVisibility({ visibilityProperty: true }) && getComputedStyle(e).clipPath === 'none' && getComputedStyle(e).display !== 'inline' && !e.matches('input, select'))
      .filter((e) => getComputedStyle(e).textOverflow !== 'ellipsis' || !e.closest('[title]'))
      .filter((e) => (e.clientWidth && e.scrollWidth > e.clientWidth + 1) || (e.matches('.button') && e.scrollHeight > e.clientHeight + 1) || e.getBoundingClientRect().right > innerWidth + 1)
      .map((e) => `${e.tagName} ${e.className} ${e.textContent.trim().slice(0, 30)}`);
    const { scrollHeight, scrollWidth } = document.documentElement;
    return scrollHeight > innerHeight || scrollWidth > innerWidth ? [...cut, 'the page scrolls'] : cut;
  });
