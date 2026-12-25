import { existsSync } from 'node:fs';
import sharp from 'sharp';
import { cardOf, FROZEN, WITH_CARD } from './card';
import { expect, keep, manyStrokes, openEditor, projectOf, test, within } from './site';

test.use({ launchOptions: WITH_CARD });

for (const [name, id] of [['the invented aircraft', 'toy'], ['the Su-25', 'su-25']] as const)
  test(`AC-008-3 frames stay under 33 ms with 500 strokes, on ${name}`, async ({ page, context }) => {
    test.skip(id !== 'toy' && !existsSync(`public/platforms/${id}/platform.json`), 'The maps of the Su-25 are not in this copy.');
    if (id !== 'toy') await context.unroute('**/platforms/**');
    await keep(page, [projectOf('busy', id, 'Busy', [{ kind: 'paint', id: 'p1', name: 'Paint 1', strokes: manyStrokes(500) }])]);
    await openEditor(page, id);
    await page.getByRole('region', { name: 'Layers' }).getByRole('button', { name: /^Paint 1/ }).click();
    const { card, real } = await cardOf(page);
    for (const mode of ['3D', 'Views', 'Texture']) {
      await page.getByRole('button', { name: mode, exact: true }).click();
      await page.waitForTimeout(1500);
      await page.evaluate(() => {
        const seen = { frames: [] as number[], tasks: 0, on: true };
        Object.assign(window, { seen });
        new PerformanceObserver((list) => (seen.tasks += seen.on ? list.getEntries().length : 0)).observe({ type: 'longtask' });
        let last = performance.now();
        const next = () => {
          const now = performance.now();
          seen.frames.push(now - last);
          last = now;
          if (seen.on) requestAnimationFrame(next);
        };
        requestAnimationFrame(next);
      });
      const box = (await page.getByRole('application').first().boundingBox())!;
      const at = (i: number) => [box.x + box.width * (0.5 + 0.3 * Math.sin(i / 14)), box.y + box.height * (0.5 + 0.2 * Math.cos(i / 9))] as const;
      await page.mouse.move(...at(0));
      await page.mouse.down();
      for (let i = 1; i < 240; i++) {
        await page.mouse.move(...at(i));
        await page.waitForTimeout(8);
      }
      await page.mouse.up();
      const { frames, tasks } = await page.evaluate(() => {
        const { seen } = window as unknown as { seen: { frames: number[]; tasks: number; on: boolean } };
        seen.on = false;
        return { frames: seen.frames.slice(5).sort((a, b) => a - b), tasks: seen.tasks };
      });
      const p95 = frames[Math.floor(frames.length * 0.95)];
      console.log(`${id}, ${mode}, 500 strokes: ${frames.length} frames, median ${frames[frames.length >> 1].toFixed(1)} ms, 95 % under ${p95.toFixed(1)} ms, ${tasks} long tasks. ${card}`);
      expect(real ? p95 : frames[frames.length >> 1]).toBeLessThan(real ? 33 : FROZEN);
    }
  });

for (const id of ['toy', 'su-25'])
  test(`AC-021-8 an own tip follows the hand, on ${id}`, async ({ page, context }) => {
    test.skip(id !== 'toy' && !existsSync(`public/platforms/${id}/platform.json`), 'The maps of the Su-25 are not in this copy.');
    if (id !== 'toy') await context.unroute('**/platforms/**');
    await page.addInitScript(() => {
      const waits: number[] = [];
      Object.assign(window, { waits });
      const send = Worker.prototype.postMessage as (this: Worker, ...rest: unknown[]) => void;
      /** When each message was sent, until its answer arrives. */
      Worker.prototype.postMessage = function (this: Worker, ...rest: unknown[]) {
        const { id, job } = rest[0] as { id?: number; job?: { kind: string } };
        if (job?.kind === 'draw stroke') {
          const start = performance.now();
          const hear = ({ data }: MessageEvent<{ id?: number }>) => {
            if (data.id !== id) return;
            waits.push(performance.now() - start);
            this.removeEventListener('message', hear);
          };
          this.addEventListener('message', hear);
        }
        send.apply(this, rest);
      } as Worker['postMessage'];
    });
    await openEditor(page, id);
    const { real } = await cardOf(page);
    await page.getByRole('button', { name: 'Add', exact: true }).click();
    await page.getByRole('button', { name: 'Paint layer', exact: true }).click();
    const settings = page.getByRole('region', { name: 'Layer settings' });
    const drawing = await sharp({ create: { width: 90, height: 90, channels: 3, background: '#ffffff' } }).composite([{ input: { create: { width: 30, height: 80, channels: 3, background: '#000000' } } }]).png().toBuffer();
    await settings.getByLabel('Add tip').setInputFiles({ name: 'bar.png', mimeType: 'image/png', buffer: drawing });
    await expect(settings.getByRole('button', { name: 'bar', exact: true })).toHaveAttribute('aria-pressed', 'true');
    for (const [size, spacing] of [[60, 25], [100, 25], [60, 5]]) {
      await settings.getByRole('slider', { name: 'Size' }).fill(String(size));
      await settings.getByRole('slider', { name: 'Spacing' }).fill(String(spacing));
      await page.waitForTimeout(1500);
      await page.evaluate(() => {
        const seen = { longest: 0 };
        Object.assign(window, { seen });
        (window as unknown as { waits: number[] }).waits.length = 0;
        new PerformanceObserver((list) => list.getEntries().forEach(({ duration }) => (seen.longest = Math.max(seen.longest, duration)))).observe({ type: 'longtask' });
      });
      const box = (await page.getByRole('application').first().boundingBox())!;
      const at = (i: number) => [box.x + box.width * (0.5 + 0.3 * Math.sin(i / 14)), box.y + box.height * (0.5 + 0.2 * Math.cos(i / 9))] as const;
      await page.mouse.move(...at(0));
      await page.mouse.down();
      for (let i = 1; i < 200; i++) {
        await page.mouse.move(...at(i));
        await page.waitForTimeout(8);
      }
      await page.mouse.up();
      const { waits, longest } = await page.evaluate(() => ({ waits: (window as unknown as { waits: number[] }).waits, longest: (window as unknown as { seen: { longest: number } }).seen.longest }));
      const sorted = [...waits].sort((a, b) => a - b);
      console.log(`${id}, own tip of size ${size} every ${spacing} %: first piece ${waits[0]?.toFixed()} ms, median ${sorted[sorted.length >> 1]?.toFixed()} ms, worst ${sorted.at(-1)?.toFixed()} ms, longest pause of the page ${longest} ms`);
      expect(waits[0]).toBeLessThan(within(100));
      expect(longest).toBeLessThan(!real ? FROZEN : id === 'toy' ? 80 : 50);
      await page.keyboard.press('Control+z');
    }
  });
