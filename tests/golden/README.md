# Golden results

The sheets, `map-decode.json` and `geometry.json` are measured on the game, so they are not in the public repository. Tests that need them are skipped when they are missing.

Made by the prototype in Chromium 2026-12-23.

- `patterns.json`, `geometry.json`, `brush-tips.json`: numbers for unit tests. Each file explains itself in `note`.
- `<name>.project.json`: a project of version 1. `<name>.sheet.webp`: the 2048 × 2048 sheet it paints, right way up, lossless. They have scheme, weathering without panel lines, and strokes with tips, fill and eraser. They have no lettering or images, because those depend on the browser.

- `map-decode.json`: what must be read at some texels of each map.

The projects and `map-decode.json` need `public/platforms/`. If you measure one of those platforms again, its golden sheet changes too: make it again with the prototype (open the project, download, turn the `.tga` into a lossless WebP).
