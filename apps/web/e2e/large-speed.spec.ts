import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { unzipSync } from 'fflate';
import { expect, painted, test } from './site';

/* With the F-35A of an installed game, which is only read: `WAR_THUNDER="…/War Thunder"`. */
const game = process.env['WAR_THUNDER'] ?? '';
const FILES = ['content/base/res/dynModelDesc.bin', 'content/base/res/aircrafts/usa_f_35.grp', 'content.hq/hq_tex/res/hq_tex_aircrafts/f_35.dxp.bin'];

test('AC-016-6 AC-016-7 AC-016-8 the F-35A at 4096: the first time in under 25 s, then in under 15, eight at once, and in under 700 MB', async ({ page }) => {
  test.skip(!game || !FILES.every((file) => existsSync(join(game, file))), 'Put the folder of the game in WAR_THUNDER to run this one.');
  test.setTimeout(240_000);
  const folder = join(mkdtempSync(join(tmpdir(), 'wingpainter-')), 'War Thunder');
  for (const file of FILES) {
    mkdirSync(join(folder, file, '..'), { recursive: true });
    copyFileSync(join(game, file), join(folder, file));
  }
  await page.addInitScript(() => {
    document.addEventListener('readystatechange', () => delete document.documentElement.dataset['aircraft']);
    delete (window as { showDirectoryPicker?: unknown }).showDirectoryPicker;
  });
  await page.goto('');
  await page.getByLabel('Find my War Thunder').setInputFiles(folder);
  await page.getByRole('button', { name: /^F-35/ }).first().click();
  await page.getByRole('link', { name: 'Start painting' }).click();
  await painted(page);
  await page.getByRole('banner').getByLabel('Skin name').fill('Sharp');
  await page.waitForTimeout(3000);

  /** What the page and its workers hold, in MB: their objects and their large buffers. */
  const devtools = await page.context().newCDPSession(page);
  const workers = new Set<string>();
  const answers = new Map<number, (result: { usedSize: number; backingStorageSize: number }) => void>();
  let last = 0;
  devtools.on('Target.attachedToTarget', ({ sessionId }) => workers.add(sessionId));
  devtools.on('Target.detachedFromTarget', ({ sessionId }) => workers.delete(sessionId));
  devtools.on('Target.receivedMessageFromTarget', ({ message }) => {
    const { id, result } = JSON.parse(message) as { id: number; result: { usedSize: number; backingStorageSize: number } };
    answers.get(id)?.(result);
  });
  await devtools.send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: false });
  const ask = (sessionId: string, method: string) =>
    new Promise<{ usedSize: number; backingStorageSize: number }>((resolve) => {
      const id = ++last;
      answers.set(id, resolve);
      void devtools.send('Target.sendMessageToTarget', { sessionId, message: JSON.stringify({ id, method }) }).catch(() => resolve({ usedSize: 0, backingStorageSize: 0 }));
    });
  /** With `clean`, after collecting what nobody uses. */
  const taken = async (clean = false) => {
    const size = ({ usedSize = 0, backingStorageSize = 0 }) => (usedSize + backingStorageSize) / 1e6;
    const each = await Promise.all(
      [...workers].map(async (id) => {
        if (clean) await ask(id, 'HeapProfiler.collectGarbage');
        return size(await ask(id, 'Runtime.getHeapUsage'));
      }),
    );
    if (clean) await devtools.send('HeapProfiler.collectGarbage');
    const own = size((await devtools.send('Runtime.getHeapUsage')) as { usedSize: number; backingStorageSize: number });
    return own + each.reduce((sum, mb) => sum + mb, 0);
  };
  const dialog = page.getByRole('dialog');
  const download = async (name: string, press: () => Promise<void>) => {
    await page.evaluate(() => {
      const seen = { longest: 0, last: performance.now() };
      Object.assign(window, { seen });
      const tick = setInterval(() => {
        if ((window as unknown as { seen: unknown }).seen !== seen) return clearInterval(tick);
        seen.longest = Math.max(seen.longest, performance.now() - seen.last);
        seen.last = performance.now();
      }, 10);
    });
    let most = 0;
    const before = await taken(true);
    const timer = setInterval(() => void taken().then((mb) => (most = Math.max(most, mb)), () => {}), 100);
    const file = page.waitForEvent('download', { timeout: 120_000 });
    const start = Date.now();
    await press();
    const zip = unzipSync(readFileSync(await (await file).path()));
    const seconds = (Date.now() - start) / 1000;
    clearInterval(timer);
    const longest = await page.evaluate(() => (window as unknown as { seen: { longest: number } }).seen.longest);
    console.log(`${name}: ${seconds.toFixed(1)} s, longest pause ${longest.toFixed(0)} ms, memory ${before.toFixed(0)} MB and ${most.toFixed(0)} MB at most`);
    return { zip, seconds, longest, most };
  };

  try {
    await page.getByRole('banner').getByRole('button', { name: 'Download' }).click();
    const first = await download('First', () => dialog.getByRole('button', { name: 'Download', exact: true }).click());
    expect(Object.entries(first.zip).filter(([name]) => name.endsWith('.tga')).map(([, bytes]) => bytes.length)).toEqual([18 + 4096 * 4096 * 4]);
    await expect(dialog).toContainText('4096 × 4096, the size of this aircraft in the game.');
    const next = await download('Next', () => dialog.getByRole('button', { name: 'Download again' }).click());
    await dialog.getByRole('button', { name: 'Keep painting' }).click();
    await page.getByRole('banner').getByRole('button', { name: 'Download' }).click();
    await dialog.getByRole('button', { name: 'Select all' }).click();
    const eight = await download('Eight', () => dialog.getByRole('button', { name: 'Download', exact: true }).click());
    const sheets = Object.entries(eight.zip).filter(([name]) => name.endsWith('.tga'));
    expect(sheets).toHaveLength(8);
    expect(new Set(sheets.map(([, bytes]) => bytes.length))).toEqual(new Set([18 + 4096 * 4096 * 4]));
    expect(first.seconds).toBeLessThan(25);
    expect(next.seconds).toBeLessThan(15);
    for (const { longest } of [first, next]) expect(longest).toBeLessThan(300);
    for (const { most } of [first, next, eight]) expect(most).toBeLessThan(700);
  } finally {
    rmSync(join(folder, '..'), { recursive: true });
  }
});
