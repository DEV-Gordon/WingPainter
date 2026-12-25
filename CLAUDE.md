# WingPainter

A free web editor that paints War Thunder aircraft skins on the aircraft itself and downloads a folder ready for `UserSkins`. No account, no server, no Photoshop. The test for every screen: as easy as one of those sites that merge two PDFs.

## Read first
1. `docs/constitution.md`: rules that never bend.
2. `docs/decisions.md`: what is already settled, and why. Do not reopen a decision without asking.
3. `specs/000-roadmap.md`: the order of work. Then the spec you are on.
4. `docs/design.md` before touching a screen.

## The prototype is the reference
`reference/prototype/` works: serve the root of the repository (`npx serve .`) and open `/reference/prototype/`. It reads the aircraft from `public/platforms/`, so it can paint every aircraft you add. It was checked in the game with the Su-25, the F/A-18A and the F-35A. When a spec and the prototype disagree, the spec wins. When a spec is silent, do what the prototype does.
- Port the maths of `engine.js` faithfully. `tests/golden/` holds its results.
- Do not port the interface code (`runtime.js`, `editor.js`, `index.html`). Rebuild it in Angular from the specs, `docs/design.md` and `reference/screens/`.
- The prototype shows still pictures of the aircraft. The real app has a 3D viewer that turns (spec 002).

## How we work
Spec-driven. One spec at a time, in roadmap order.
1. Read the spec. If something is ambiguous, ask before coding.
2. Write a short plan: files, public types, tests.
3. Work through its tasks. Every acceptance criterion (AC-…) gets at least one automated test that names it.
4. A spec is done only when its tests pass **in the new code** and its result matches the prototype. Code that exists in `reference/` never counts as done.
5. Then mark it in the Done column of `specs/000-roadmap.md` and leave the changes uncommitted for Carlos to review. One spec per session: the next one starts with "read CLAUDE.md and the roadmap, and go on with the first spec that is not done".
6. Stop at the end of each spec: list which ACs pass, what you could not check, and what Carlos must check in the game.
7. **Carlos commits and pushes, never Claude.** This repository is public. When work is ready, list the changed files and suggest a commit message; he reviews and does the rest.

Carlos talks in Spanish; answer him in Spanish. Everything in the repository is in English: code, comments, commits, docs, interface.

## Stack
- Angular 22, standalone components, signals, no SSR. TypeScript 6.0.x: Angular 22 does not accept TypeScript 7 yet.
- Three.js with `three-mesh-bvh` for the viewer. WebGL 2.
- `fflate` for ZIP, Dexie for IndexedDB, Vitest for units, Playwright for flows.
- npm workspaces: `packages/engine` (pure TypeScript, no Angular, no DOM), `packages/game-files` (the same, GPL-3) and `apps/web`.
- Check current versions before installing. If a peer dependency complains, fix the version; never use `--force`.

## Commands
`npm run dev` (the app, at http://localhost:4200) · `npm run test` · `npm run lint` · `npm run typecheck` · `npm run build` (the public site, in `dist/web`, without aircraft; it fails if it holds anything of the game) · `npm run test:e2e` · `npm run ci` (all but `dev` and `test:game`)

`WAR_THUNDER="…/War Thunder" npm run test:game` measures the 356 models of an installed game. It takes several minutes; run it after any change in `packages/game-files`.

The browser tests need `npx playwright install chromium` once. They paint an invented aircraft, so they also run without `public/platforms/`.

## Aircraft
The app reads them from the user's game with `packages/game-files` (spec 012, `docs/measuring.md`) and keeps them in the browser. That package is GPL-3 and must not depend on Angular or the DOM.

For development there are also four in `public/platforms/`: `index.json`, and for each platform a `platform.json` (see `schemas/platform.schema.json`) and a `maps/` folder. The app only reads them. Never edit them here.

## Never
- Run `git commit` or `git push`.
- Commit anything extracted from the game or measured on it. `public/platforms/`, `reference/screens/` and part of `tests/golden/` are git-ignored. Tests that need them are skipped with a clear message when they are missing. See `docs/legal.md`.
- Add a backend, accounts, analytics or trackers.
- Send a user's file anywhere. Everything happens in the browser.
- Put "War Thunder" in the product name. "WingPainter, for War Thunder" is fine.
