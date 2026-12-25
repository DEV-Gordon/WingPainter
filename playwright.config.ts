import { defineConfig } from '@playwright/test';

const PORT = 4300;
const SITE = `http://localhost:${PORT}/wingpainter/`;

const SPEED = /AC-003-6|AC-008-3|AC-013-7|AC-014-1 under|AC-016-7|AC-017-9|AC-018-6 turning|AC-019-9|AC-021-8|AC-015-3|AC-015-11/;

export default defineConfig({
  testDir: 'apps/web/e2e',
  timeout: 90_000,
  expect: { timeout: 30_000 },
  workers: 2,
  /* On GitHub, one failure alone does not stop everything: the test runs again, and the report calls it flaky. Look at those: one was a real mistake. */
  retries: process.env['CI'] ? 1 : 0,
  reporter: [['list']],
  /* What measures time goes last and alone: next to another test, it would measure that one too. */
  projects: [
    { name: 'flows', grepInvert: SPEED },
    /* The shared machines of GitHub have no graphics card and are never as fast twice: they say nothing about speed. */
    ...(process.env['CI'] ? [] : [{ name: 'speed', grep: SPEED, dependencies: ['flows'], workers: 1 }]),
  ],
  use: {
    baseURL: SITE,
    /* It would answer before the invented aircraft can. `release.spec.ts` tries it. */
    serviceWorkers: 'block',
    /* The aircraft of the first screen stays still. */
    contextOptions: { reducedMotion: 'reduce' },
    viewport: { width: 1280, height: 800 },
    /* WebGL without a graphics card, the same everywhere. */
    launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--js-flags=--expose-gc'] },
  },
  /* Waits for its message, not for the port: under WSL, a closed port can take two minutes to answer. */
  webServer: { command: `node apps/web/e2e/serve.js ${PORT}`, wait: { stdout: /Serving/ } },
});
