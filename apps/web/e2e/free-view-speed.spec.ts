import { existsSync } from 'node:fs';
import { expect, openEditor, test } from './site';

/* A real graphics card, if there is one: see paint-speed.spec.ts. */
const WSL = existsSync('/dev/dxg') ? { env: { ...process.env, GALLIUM_DRIVER: 'd3d12', LD_LIBRARY_PATH: '/usr/lib/wsl/lib' } } : {};
test.use({ launchOptions: { args: ['--use-angle=gl', '--ignore-gpu-blocklist', '--enable-gpu', '--enable-unsafe-swiftshader'], ...WSL } });

test('AC-018-6 turning and moving goes at 60 fps', async ({ page, context }) => {
  const id = existsSync('public/platforms/su-25/platform.json') ? 'su-25' : 'toy';
  if (id !== 'toy') await context.unroute('**/platforms/**');
  await openEditor(page, id);
  await page.waitForTimeout(3000);
  const card = await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2');
    const names = gl?.getExtension('WEBGL_debug_renderer_info');
    return gl && names ? String(gl.getParameter(names.UNMASKED_RENDERER_WEBGL)) : 'none';
  });
  const box = (await page.getByRole('application').boundingBox())!;
  for (const button of ['left', 'right'] as const) {
    await page.evaluate(() => {
      const seen = { frames: [] as number[], on: true };
      Object.assign(window, { seen });
      let last = performance.now();
      const next = () => {
        seen.frames.push(performance.now() - last);
        last = performance.now();
        if (seen.on) requestAnimationFrame(next);
      };
      requestAnimationFrame(next);
    });
    const at = (i: number) => [box.x + box.width * (0.5 + 0.3 * Math.sin(i / 14)), box.y + box.height * (0.5 + 0.3 * Math.sin(i / 9))] as const;
    await page.mouse.move(...at(0));
    await page.mouse.down({ button });
    for (let i = 1; i < 240; i++) {
      await page.mouse.move(...at(i));
      await page.waitForTimeout(8);
    }
    await page.mouse.up({ button });
    const frames = await page.evaluate(() => {
      const { seen } = window as unknown as { seen: { frames: number[]; on: boolean } };
      seen.on = false;
      return seen.frames.slice(5).sort((a, b) => a - b);
    });
    const p95 = frames[Math.floor(frames.length * 0.95)];
    console.log(`${id}, ${button} button: ${frames.length} frames, median ${frames[frames.length >> 1].toFixed(1)} ms, 95 % under ${p95.toFixed(1)} ms. ${card}`);
    if (!/swiftshader|llvmpipe|software|none/i.test(card)) expect(p95).toBeLessThan(20);
  }
});
