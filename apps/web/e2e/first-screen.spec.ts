import type { Page } from '@playwright/test';
import type { Layer } from '@wingpainter/engine';
import { chooserGives, gameFiles } from './invented-game';
import { expect, home, keep, kept, openEditor, openNew, painted, PLAIN, projectOf, showAircraft, skinMenu, test, within } from './site';

const name = (page: Page) => page.getByRole('banner').getByLabel('Skin name');
const card = (page: Page, title: string) => page.getByRole('listitem').getByRole('button', { name: new RegExp(`^${title}`) });
const newSkin = async (page: Page) => {
  await page.getByRole('button', { name: 'File', exact: true }).click();
  await page.getByRole('button', { name: 'New skin' }).click();
  await expect(name(page)).toHaveValue('Toy');
};
const toSkins = async (page: Page) => {
  await page.getByRole('link', { name: 'WingPainter' }).click();
  await expect(page.getByRole('heading', { name: 'My skins' })).toBeVisible();
};
const withImage = (source: string): Layer => ({ kind: 'marks', id: 'marks', items: [{ id: 'm', places: [], image: { source: `file:${source}`, shape: 'Original' } }] });
/** The colours in the middle of the picture of a card, or null without one. */
const pictureOf = (page: Page, title: string) =>
  card(page, title).evaluate(async (row) => {
    const img = row.querySelector('img');
    if (!img) return null;
    await img.decode();
    const canvas = new OffscreenCanvas(img.naturalWidth, img.naturalHeight);
    const pen = canvas.getContext('2d')!;
    pen.drawImage(img, 0, 0);
    const { data } = pen.getImageData(0, 0, canvas.width, canvas.height);
    const sum = [0, 0, 0, 0];
    for (let i = 0; i < data.length; i += 4) if (data[i + 3] === 255) for (let c = 0; c < 4; c++) sum[c] += c < 3 ? data[i + c] : 1;
    return { width: canvas.width, height: canvas.height, corner: data[3], solid: sum[3], red: sum[0] / sum[3], blue: sum[2] / sum[3] };
  });

test('AC-019-1 two clicks to paint, and one to go on another day', async ({ page }) => {
  await page.goto('');
  await page.getByRole('button', { name: /^B-52/ }).click();
  await page.getByRole('link', { name: 'Start painting' }).click();
  await painted(page);
  await name(page).fill('Mine');
  await expect(page.getByText('Saved in this browser')).toBeVisible();
  await page.goto('');
  await page.getByRole('link', { name: 'Continue Mine' }).click();
  await painted(page);
  await expect(name(page)).toHaveValue('Mine');
});

test('AC-019-2 AC-019-11 two skins of one aircraft, each with its address', async ({ page }) => {
  await openNew(page);
  await expect(page).toHaveURL(/skin=new$/);
  await name(page).fill('First');
  await expect(page).toHaveURL(/skin=[0-9a-f-]{36}$/);
  const first = page.url();
  await newSkin(page);
  await expect(page).toHaveURL(/skin=new$/);
  /* Nobody changed it, so it is not kept. */
  expect((await kept(page)).skins).toHaveLength(1);
  await name(page).fill('Second');
  await expect(page).toHaveURL(/skin=[0-9a-f-]{36}$/);
  const second = page.url();
  expect(second).not.toBe(first);
  await expect(page.getByText('Saved in this browser')).toBeVisible();

  await page.goBack();
  await expect(name(page)).toHaveValue('First');
  expect(page.url()).toBe(first);
  await page.reload();
  await painted(page);
  await expect(name(page)).toHaveValue('First');
  /* An address of before does not say which one. */
  await page.goto('about:blank');
  await openEditor(page);
  await expect(name(page)).toHaveValue('Second');
  expect(page.url()).toBe(second);
  expect((await kept(page)).skins).toHaveLength(2);

  await toSkins(page);
  await expect(page.getByRole('status')).toHaveText('2 skins');
  await card(page, 'First').dblclick();
  await painted(page);
  await expect(name(page)).toHaveValue('First');
});

test('AC-019-3 skins of before show with their colours, and open the same', async ({ page }) => {
  await keep(page, [projectOf('old', 'toy', 'Veteran'), projectOf('far', 'mig-21-bis', 'Far away')]);
  await expect(card(page, 'Veteran')).toBeVisible();
  await expect(card(page, 'Veteran').locator('wp-skin-picture span')).toHaveCSS('background-color', 'rgb(48, 96, 192)');
  /* Neither here nor in a game: it says what to look for. */
  await card(page, 'Far away').click();
  await expect(page.getByText('The MiG-21bis is read from your game. Find your War Thunder to go on.')).toBeVisible();
  await expect(page.getByRole('link', { name: /^Continue/ })).toHaveCount(0);
  await card(page, 'Veteran').click();
  await page.getByRole('link', { name: 'Continue Veteran' }).click();
  await painted(page);
  await expect(name(page)).toHaveValue('Veteran');
  await expect(page).toHaveURL(/skin=old$/);
});

test('AC-019-4 rename, duplicate and delete change only that skin', async ({ page }) => {
  await keep(page, [projectOf('one', 'toy', 'Shark', [withImage('fin')]), projectOf('two', 'toy', 'Other')], ['fin']);
  await skinMenu(page, 'Shark', 'Duplicate');
  await expect(card(page, 'Shark copy')).toBeVisible();
  await skinMenu(page, 'Shark', 'Rename');
  const field = page.getByRole('listitem').getByLabel('Skin name');
  await expect(field).toBeFocused();
  await page.keyboard.type('Tiger');
  await page.keyboard.press('Enter');
  await expect(card(page, 'Tiger')).toBeVisible();
  /* Escape leaves it as it was. */
  await skinMenu(page, 'Other', 'Rename');
  await expect(field).toBeFocused();
  await page.keyboard.type('Nothing');
  await page.keyboard.press('Escape');
  await expect(card(page, 'Other')).toBeVisible();
  await skinMenu(page, 'Tiger', 'Delete');
  await expect(page.getByRole('button', { name: 'Keep it' })).toBeFocused();
  await page.getByRole('button', { name: 'Delete skin' }).click();
  await expect(page.getByRole('status')).toHaveText('2 skins');
  /* The copy still has its image. */
  expect((await kept(page)).images).toEqual(['fin']);
  const file = page.waitForEvent('download');
  await skinMenu(page, 'Shark copy', 'Save project file');
  expect((await file).suggestedFilename()).toBe('Shark_copy.wingpainter');
  await skinMenu(page, 'Shark copy', 'Delete');
  await page.getByRole('button', { name: 'Delete skin' }).click();
  await expect(page.getByRole('status')).toHaveText('1 skin');
  expect(await kept(page)).toEqual({ skins: ['two'], images: [] });
});

test('AC-019-8 the picture of a skin has its last paint, and goes away with it', async ({ page }) => {
  await openEditor(page);
  await name(page).fill('Painted');
  await page.getByRole('button', { name: 'Hide Camouflage', exact: true }).click();
  await page.getByRole('region', { name: 'Layers' }).getByRole('button', { name: /^Base/ }).first().click();
  const colour = page.getByRole('region', { name: 'Layer settings' }).getByLabel('Your own color');
  await colour.fill('#d01010');
  /* At once: it does not wait until it rests. */
  await toSkins(page);
  await expect.poll(() => pictureOf(page, 'Painted')).toMatchObject({ width: 320, height: 180, corner: 0 });
  const red = (await pictureOf(page, 'Painted'))!;
  expect(red.solid).toBeGreaterThan(1500);
  expect(red.red).toBeGreaterThan(red.blue + 40);
  await page.getByRole('link', { name: 'Continue Painted' }).click();
  await painted(page);
  await page.getByRole('region', { name: 'Layers' }).getByRole('button', { name: /^Base/ }).first().click();
  await colour.fill('#1010d0');
  await toSkins(page);
  await expect.poll(async () => { const now = await pictureOf(page, 'Painted'); return !!now && now.blue > now.red + 40; }).toBe(true);
  await page.screenshot({ path: test.info().outputPath('skins.png') });
  const pictures = () => page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve) => { const request = indexedDB.open('wingpainter'); request.onsuccess = () => resolve(request.result); });
    const count = await new Promise<number>((resolve) => { const request = db.transaction('pictures').objectStore('pictures').count(); request.onsuccess = () => resolve(request.result); });
    db.close();
    return count;
  });
  expect(await pictures()).toBe(1);
  await skinMenu(page, 'Painted', 'Delete');
  await page.getByRole('button', { name: 'Delete skin' }).click();
  await expect(page.getByRole('heading', { name: 'Choose an aircraft' })).toBeVisible();
  expect(await pictures()).toBe(0);
});

test('the aircraft with skins say how many, and the last ones are at hand', async ({ page }) => {
  await keep(page, [projectOf('one', 'toy', 'Shark'), projectOf('two', 'toy', 'Tiger')]);
  await showAircraft(page);
  await page.getByRole('button', { name: 'Recent: B-52H' }).click();
  await expect(page.getByRole('button', { name: /^B-52H/ })).toBeInViewport();
  await page.getByRole('button', { name: '2 skins' }).click();
  await expect(page.getByLabel('Search skins')).toHaveValue('Toy');
  await expect(page.getByRole('status')).toHaveText('2 skins');
});

test.describe('with a game', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => document.addEventListener('readystatechange', () => delete document.documentElement.dataset['aircraft']));
    await chooserGives(page, gameFiles());
    await page.getByRole('button', { name: 'Find my War Thunder' }).click();
    await expect(page.getByRole('status')).toHaveText('5 aircraft');
  });

  test('AC-019-6 an aircraft that was never opened shows its shape at once, and only the last one that was chosen', async ({ page }) => {
    const view = page.getByRole('application');
    for (const row of ['F-15A', 'A-10C', 'Su-25', 'A-10A', 'F-15A', 'A-10C', 'Su-25', 'A-10A', 'F-15A', 'A-10C']) await page.getByRole('button', { name: new RegExp(`^${row}`) }).click();
    await expect(view).toHaveAccessibleName(/^A-10C in 3D/);
    const sky = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--view'));
    expect(sky).toBeTruthy();
    /* Something is in the middle of the view: the aircraft, in grey. */
    await expect
      .poll(async () => {
        const bytes = [...(await view.screenshot(PLAIN))];
        return new Set(bytes).size > 1 && bytes.length;
      })
      .toBeGreaterThan(8000);
    await page.screenshot({ path: test.info().outputPath('shape.png') });
    await expect(page.getByRole('alert')).toHaveCount(0);
    /* Nothing of it was kept. */
    await expect(page.getByText('kept in this browser')).toHaveCount(0);
  });

  test('AC-019-10 with the keyboard: to a skin, its menu and back to its aircraft', async ({ page }) => {
    await page.getByRole('button', { name: /^Su-25/ }).click();
    await page.getByRole('link', { name: 'Start painting' }).click();
    await painted(page);
    await name(page).fill('Keys');
    await home(page);
    const tabTo = async (label: string) => {
      for (let i = 0; i < 40; i++) {
        await page.keyboard.press('Tab');
        if (await page.evaluate((label) => (document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent ?? '').trim().startsWith(label), label)) return;
      }
      throw new Error(`The keyboard does not get to ${label}.`);
    };
    await page.getByRole('button', { name: 'My skins' }).focus();
    await page.keyboard.press('Enter');
    await tabTo('More for Keys');
    await page.keyboard.press('Enter');
    await tabTo('Rename');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('listitem').getByLabel('Skin name')).toBeFocused();
    await page.keyboard.type('Pilot');
    await page.keyboard.press('Enter');
    await expect(card(page, 'Pilot')).toBeVisible();
    await tabTo('Continue Pilot');
    await page.keyboard.press('Enter');
    await painted(page);
    await expect(name(page)).toHaveValue('Pilot');
  });
});

test('AC-019-9 AC-033-4 the lists answer in under 100 ms, with 537 aircraft and 100 skins', async ({ page }) => {
  await keep(page, Array.from({ length: 100 }, (_, i) => projectOf(`s${i}`, 'toy', `Skin ${i}`)));
  await page.waitForTimeout(3000);
  const typing = (label: string, text: string) =>
    page.getByLabel(label).evaluate(async (input: HTMLInputElement, text) => {
      const times: number[] = [];
      for (let n = 1; n <= text.length; n++) {
        const start = performance.now();
        input.value = text.slice(0, n);
        input.dispatchEvent(new Event('input', { bubbles: true }));
        await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve)));
        times.push(performance.now() - start);
        await new Promise((resolve) => setTimeout(resolve, 300));
      }
      return times;
    }, text);
  const skins = await typing('Search skins', 'skin 7');
  await expect(page.getByRole('status')).toHaveText('11 skins');
  await showAircraft(page);
  const aircraft = await typing('Search aircraft', 'f-16c');
  console.log(`Searching: skins ${skins.map((t) => t.toFixed())} ms, aircraft ${aircraft.map((t) => t.toFixed())} ms`);
  expect(Math.max(...skins, ...aircraft)).toBeLessThan(within(100));
});
