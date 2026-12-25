# Reading the aircraft of the game

Reads an aircraft from the files of War Thunder that the user points to, and makes what the editor needs to paint it: its position maps, its measures and a mesh for the viewer. Bytes in, bytes out: no DOM, no network, and nothing is ever written in the game's folder.

`src/read/` opens the files; `src/measure/` measures the aircraft, as [`docs/measuring.md`](../../docs/measuring.md) says.

**This package is GPL-3**, unlike the rest of the repository. See [`LICENSE`](LICENSE).
- `src/read/wtlz.js` is the decompressor of [WT Skin Studio](https://github.com/Leo-romeo/WTSkinStudio), by its authors.
- `packs.ts`, `materials.ts` and `model.ts` follow its readers, which it ported from Dagor Asset Explorer.
