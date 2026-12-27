import { expect, openEditor, test } from './site';

test('AC-027-1 AC-027-2 AC-027-3 the report is seen, changed and only then opened in GitHub', async ({ page, context, errors }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const outside: string[] = [];
  await context.route(/^https?:\/\/(?!localhost)/, (route) => {
    outside.push(route.request().url());
    return route.fulfill({ contentType: 'text/html', body: '<title>GitHub</title>' });
  });
  await openEditor(page);
  await page.getByRole('banner').getByLabel('Skin name').fill('Secret Tiger');
  await page.getByRole('button', { name: 'File', exact: true }).click();
  await page.getByLabel('Open project file').setInputFiles({ name: 'my-secret-file.wingpainter', mimeType: '', buffer: Buffer.from('nothing') });
  await expect(page.getByRole('banner').getByRole('alert')).toBeVisible();
  errors.length = 0;

  await page.getByRole('button', { name: 'File', exact: true }).click();
  await page.getByRole('button', { name: 'Report a problem' }).click();
  const report = page.getByRole('textbox', { name: 'The report' });
  await expect(report).toBeFocused();
  const text = await report.inputValue();
  expect(text).toMatch(/WingPainter \d+\.\d+\.\d+\nBrowser: .*\d+, \w+/);
  expect(text).toContain('Aircraft in use: Toy (toy)');
  expect(text).toContain('This is not a WingPainter project.');
  expect(text).not.toMatch(/secret/i);

  /* It goes under the question. Ctrl+E is not for the editor now. */
  await page.keyboard.type('The tail is blue');
  await page.keyboard.press('Control+e');
  await expect(page.getByRole('dialog')).toHaveCount(1);
  expect((await report.inputValue()).split('\n')[2]).toBe('The tail is blue');
  await page.getByRole('button', { name: 'Copy', exact: true }).click();
  await expect(page.getByText('Copied.')).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(await report.inputValue());
  expect(outside).toEqual([]);

  const other = context.waitForEvent('page');
  await page.getByRole('link', { name: 'Open in GitHub' }).click();
  await (await other).waitForLoadState();
  expect(outside).toHaveLength(1);
  const { origin, pathname, searchParams } = new URL(outside[0]);
  expect(origin + pathname).toBe('https://github.com/DEV-Gordon/WingPainter/issues/new');
  expect(searchParams.get('body')).toBe(await report.inputValue());

  await report.fill('long '.repeat(4000));
  await expect(page.getByText('It is too long for GitHub')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('AC-027-1 it is on the page of questions and next to an error', async ({ page, errors }) => {
  await page.goto('#/questions');
  await page.getByRole('button', { name: 'Report a problem' }).click();
  await expect(page.getByRole('textbox', { name: 'The report' })).toHaveValue(/Aircraft in use: none open/);
  await page.keyboard.press('Escape');
  await page.goto('');
  await page.getByLabel('Open project file').setInputFiles({ name: 'bad.wingpainter', mimeType: '', buffer: Buffer.from('nothing') });
  await page.getByRole('button', { name: 'Report a problem' }).click();
  await expect(page.getByRole('textbox', { name: 'The report' })).toHaveValue(/This is not a WingPainter project/);
  errors.length = 0;
});
