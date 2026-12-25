import { existsSync } from 'node:fs';
import type { LaunchOptions, Page } from '@playwright/test';

/* Under WSL, the card of Windows needs to be asked for by name. */
const WSL = existsSync('/dev/dxg') ? { env: { ...process.env, GALLIUM_DRIVER: 'd3d12', LD_LIBRARY_PATH: '/usr/lib/wsl/lib' } } : {};

/** The other tests draw without a graphics card. Those of speed look for a real one. `NO_CARD=1` tries them as GitHub runs them. */
export const WITH_CARD: LaunchOptions = process.env['NO_CARD']
  ? { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }
  : { args: ['--use-angle=gl', '--ignore-gpu-blocklist', '--enable-gpu', '--enable-unsafe-swiftshader'], ...WSL };

/** Without a card the processor draws the picture, and that takes most of the time: the limits of the specs say nothing there. This one, in ms, only sees that the page does not freeze. For frames it goes with the median, since a few always take long. */
export const FROZEN = 250;

/** What draws, and whether it is a real card. */
export const cardOf = async (page: Page) => {
  const card = await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2');
    const names = gl?.getExtension('WEBGL_debug_renderer_info');
    return gl && names ? String(gl.getParameter(names.UNMASKED_RENDERER_WEBGL)) : 'none';
  });
  return { card, real: !/swiftshader|llvmpipe|software|none/i.test(card) };
};
