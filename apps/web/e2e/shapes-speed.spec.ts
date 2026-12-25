import { existsSync } from 'node:fs';
import type { DrawnShape } from '@wingpainter/engine';
import { expect, keep, manyStrokes, openEditor, projectOf, test } from './site';

/* A real graphics card, if there is one: see paint-speed.spec.ts. */
const WSL = existsSync('/dev/dxg') ? { env: { ...process.env, GALLIUM_DRIVER: 'd3d12', LD_LIBRARY_PATH: '/usr/lib/wsl/lib' } } : {};
test.use({ launchOptions: { args: ['--use-angle=gl', '--ignore-gpu-blocklist', '--enable-gpu', '--enable-unsafe-swiftshader'], ...WSL } });

test('AC-013-7 dragging a shape stays under 33 ms with 200 shapes and 500 strokes', async ({ page }) => {
  const shape = (i: number): DrawnShape => ({ tool: 'shape', id: `s${i}`, strength: 1, shape: (['Rectangle', 'Ellipse', 'Triangle', 'Polygon'] as const)[i % 4], color: '#d3222a', axis: 'top', x: ((i * 7) % 40) / 10 - 2, y: 0.15, z: (i % 2 ? 1 : -1) * (1 + ((i * 13) % 38) / 10), reach: 0.4, width: 0.3, height: 0.2, rotation: i % 90, bothSides: false });
  const big: DrawnShape = { ...shape(0), id: 'big', shape: 'Rectangle', color: '#ff00ff', x: 0, z: 3, width: 2, height: 2, rotation: 0 };
  const lines = manyStrokes(500);
  await keep(page, [projectOf('00000000-0000-4000-8000-0000000000aa', 'toy', 'Busy', [{ kind: 'paint', id: 'p1', name: 'Paint 1', strokes: [...lines.slice(0, 250), ...Array.from({ length: 199 }, (_, i) => shape(i)), big, ...lines.slice(250)] }])]);
  await openEditor(page);
  await page.getByRole('region', { name: 'Layers' }).getByRole('button', { name: /^Paint 1/ }).click();
  await page.getByRole('button', { name: 'Views', exact: true }).click();
  await page.getByRole('button', { name: 'Enlarge the top view' }).click();
  await page.getByRole('group', { name: 'Tool' }).getByRole('button', { name: 'Shapes' }).click();
  await page.getByRole('listitem').getByRole('button', { name: 'Rectangle' }).first().click();
  await page.waitForTimeout(3000);
  const card = await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2');
    const names = gl?.getExtension('WEBGL_debug_renderer_info');
    return gl && names ? String(gl.getParameter(names.UNMASKED_RENDERER_WEBGL)) : 'none';
  });
  await page.evaluate(() => {
    const seen = { frames: [] as number[], tasks: 0, on: true };
    Object.assign(window, { seen });
    new PerformanceObserver((list) => (seen.tasks += seen.on ? list.getEntries().length : 0)).observe({ type: 'longtask' });
    let last = performance.now();
    const next = () => {
      seen.frames.push(performance.now() - last);
      last = performance.now();
      if (seen.on) requestAnimationFrame(next);
    };
    requestAnimationFrame(next);
  });
  const box = (await page.getByRole('application', { name: /top view/ }).boundingBox())!;
  const at = (x: number, y: number) => [box.x + box.width * x, box.y + box.height * y] as const;
  await page.mouse.move(...at(0.5, 0.72));
  await page.mouse.down();
  for (let i = 1; i < 240; i++) {
    await page.mouse.move(...at(0.5 + 0.05 * Math.sin(i / 14), 0.72 + 0.04 * Math.sin(i / 9)));
    await page.waitForTimeout(8);
  }
  const { frames, tasks } = await page.evaluate(() => {
    const { seen } = window as unknown as { seen: { frames: number[]; tasks: number; on: boolean } };
    seen.on = false;
    return { frames: seen.frames.slice(5).sort((a, b) => a - b), tasks: seen.tasks };
  });
  await page.mouse.up();
  /* It did move. */
  await expect(page.getByRole('button', { name: 'Undo' })).toBeEnabled();
  const p95 = frames[Math.floor(frames.length * 0.95)];
  console.log(`200 shapes and 500 strokes: ${frames.length} frames, median ${frames[frames.length >> 1].toFixed(1)} ms, 95 % under ${p95.toFixed(1)} ms, ${tasks} long tasks. ${card}`);
  if (!/swiftshader|llvmpipe|software|none/i.test(card)) expect(p95).toBeLessThan(33);
  else expect(tasks).toBeLessThan(frames.length * 0.05);
});
