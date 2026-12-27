import { ES } from '../src/app/language/es';
import { QUESTIONS } from '../src/app/questions/questions';
import { expect, openEditor, test } from './site';

const all = QUESTIONS.flatMap(({ questions }) => questions);

for (const [locale, say] of [['en-US', (text: string) => text], ['es-CO', (text: string) => ES[text]]] as const)
  test.describe(`in ${locale}`, () => {
    test.use({ locale });

    test('AC-025-1 every question opens and closes, with the mouse and the keyboard', async ({ page }) => {
      await page.goto('#/questions');
      await expect(page).toHaveTitle(say('Questions, WingPainter'));
      await expect(page.locator('details')).toHaveCount(10);
      for (const { id, question, answer } of all) {
        const [title, text] = [page.getByText(say(question), { exact: true }), page.getByText(say(answer[0]), { exact: true })];
        await expect(text).toBeHidden();
        await title.click();
        await expect(text).toBeVisible();
        await expect(page).toHaveURL(new RegExp(`#/questions/${id}$`));
        await title.click();
        await expect(text).toBeHidden();
        await expect(page).toHaveURL(/#\/questions$/);
        await title.press('Enter');
        await expect(text).toBeVisible();
        await title.press('Space');
        await expect(text).toBeHidden();
      }
    });
  });

test('AC-025-2 the address of a question opens it, in sight', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 320 });
  const answer = (id: string) => page.getByText(all.find((each) => each.id === id)!.answer[0], { exact: true });
  await page.goto('#/questions/tanks');
  await expect(answer('tanks')).toBeInViewport();
  await expect(page.locator('details[open]')).toHaveCount(1);
  await expect(page.locator('details[open] summary')).toBeFocused();
  /* Another address in the same tab. */
  await page.evaluate(() => (location.hash = '#/questions/folder'));
  await expect(answer('folder')).toBeInViewport();
  /* One that never was. */
  await page.goto('about:blank');
  await page.goto('#/questions/nothing');
  await expect(page.locator('details')).toHaveCount(10);
  await expect(page.locator('details[open]')).toHaveCount(0);
});

test('AC-025-3 from the first screen, the editor and the download, and nothing is lost', async ({ page, context }) => {
  await page.goto('');
  await page.getByRole('link', { name: 'Questions' }).click();
  await expect(page.getByRole('heading', { name: 'Questions' })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Choose an aircraft' })).toBeVisible();

  await openEditor(page);
  await page.getByRole('button', { name: 'Undo', exact: true }).waitFor();
  await page.getByRole('region', { name: 'Layers' }).getByRole('button', { name: /^Weathering/ }).click();
  await page.getByRole('slider', { name: 'Dirt' }).fill('77');
  const opens = async (press: () => Promise<void>, address: RegExp) => {
    const other = context.waitForEvent('page');
    await press();
    await expect(await other).toHaveURL(address);
    await expect((await other).locator('details')).toHaveCount(10);
    await (await other).close();
  };
  await page.getByRole('button', { name: 'File', exact: true }).click();
  await opens(() => page.getByRole('link', { name: 'Questions' }).click(), /#\/questions$/);
  await page.getByRole('button', { name: 'How to install' }).click();
  await opens(() => page.getByRole('link', { name: 'Is it not in the game?' }).click(), /#\/questions\/not-in-game$/);
  await page.keyboard.press('Escape');
  /* The change is there, and it can still be undone. */
  await expect(page.getByRole('slider', { name: 'Dirt' })).toHaveValue('77');
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(page.getByRole('slider', { name: 'Dirt' })).not.toHaveValue('77');
});
