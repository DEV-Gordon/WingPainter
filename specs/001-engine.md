# 001 Engine

The painter as a pure TypeScript package: position map in, coloured sheet out. No screen.

## Why
Everything else shows or changes what this package computes. It must be exact, and it must be easy to test.

## The position map
A lossless WebP, three square tiles one under the other (2048 × 6144, or 1024 × 3072 for the preview). Decode it **without** premultiplied alpha and without colour conversion.

| Tile | R | G | B |
|---|---|---|---|
| 1, high | x, bits 11 to 4 | y, bits 11 to 4 | z, bits 11 to 4 |
| 2, low | x bits 3 to 0 in the high nibble; flags in the low one | y bits 3 to 0, high nibble | z bits 3 to 0, high nibble |
| 3, aux | shade × 200 | normal y (high nibble), normal z (low nibble) | coverage, 0 to 255 |

- Coordinate = value ÷ 4095 × 2R − R, in metres, where R is the `range` of the platform (10 for a fighter, 30 for a B-52). x forward, y up, z right.
- Normal component = nibble ÷ 7.5 − 1. The sign of normal x is not stored.
- Tile 1, R = 255 means "not skin" (wheels, gear, nozzles): shade only, never paint.
- Tile 2, R low nibble. Flag 8: seen from below. Flag 4: position not certain; it never takes the underside colour.
- Tile 2, B low nibble, two lowest bits: the part. 0 body, 1 wing, 2 tail.
- The view maps of the prototype (`hero`, `left`…) have a fourth tile with the texel, and flag 8 in G for points of a second texture. The new viewer does not need them.

## Several textures
A variant lists its textures: `{ from, map }`. Paint one sheet for each map. Variants that share a map get the same picture: paint it once. Panel lines (spec 007) belong to the first texture only.

## Order of paint
Base with its underside, then the layers from bottom to top, then shade. Weathering is a layer like the others: what is below it gets dirty, what is above stays clean.

## Platform data
`platform.json`, described by `schemas/platform.schema.json`. `jet` is a list. `gun` can be `null`: no gun soot then. `hinge` and `slat` are points `[z, x]` to join with straight lines (`along` in the prototype).

## Rules worth knowing before porting
1. **Smooth edges.** Where two colours meet, take four samples inside the texel and mix them. Code 254 is underside, 255 is "nothing here".
2. **Marks.** A mark projects along an axis (side, top, bottom). It only lands on skin that faces that way and lies within reach. See `decalAt`.
3. **Two sides.** On the other side, text and images are laid out again so they read well; they are not mirrored unless the user asks.
4. **Strokes.** Coverage is the largest of its segments, so a stroke never darkens itself. Then it is laid over what was there. A brush does not reach through a thin wing: it skips skin whose normal points away (dot product below −0.15).
5. **Brush tips** are masks fixed to the skin, so their grain has a real size.
6. **Soot** comes from the nozzle ring of the platform and opens as a cone. Do not move it by eye.

## Public surface
```ts
decodeMap(rgba, width, height, { metresPerTexel, range }): PositionMap
blkFile(variant): string                              // the text of the .blk
prepare(project, platform, assets): Recipe            // patterns, noise, stroke index: reusable
paint(map, recipe, out, only?: Int32Array): void      // only = repaint just these points
exportSheet(map2048, recipe, onProgress, signal): Uint8Array   // the .tga
readPanelLines(tga: ArrayBuffer): PanelLines          // throws typed errors
```
Images and lettering arrive already drawn, as RGBA with their size. The engine never draws text.

Settled while building it:
- Strokes are kept in 16 bits and rounded after each one. The prototype rounded to 8 bits, so a layer painted stroke by stroke could end up 2 levels away from the same layer painted at once.
- `decodeMap` takes `hasPanelLines: false` for the second and later textures.
- `connectEngine` and `serveEngine` are the two ends of the worker. They take a `Port`, so the same code runs over a worker or, in the tests, over a Node channel.

## Tasks
1. Workspaces, strict TypeScript, lint, Vitest, CI script.
2. Noise, hash and random generator. 3. Decode the map. 4. Patterns, areas, underside edge.
5. Base and camouflage with smooth edges. 6. Marks with smaller copies of the image. 7. Weathering. 8. Strokes, tips and index.
9. Panel lines from a TGA. 10. Export in bands. 11. Worker wrapper with cancellation.

## Acceptance
- **AC-001-1** `patterns.json`, `geometry.json`, `brush-tips.json` and `map-decode.json` match exactly (six decimals where there are decimals).
- **AC-001-2** Painting `su-25.project.json`, `fa-18a.project.json` and `f-84f.project.json` gives the sheets of the same name: 99.9 % of the texels within 2 levels per channel. These tests need `public/platforms/`; skip them with a clear message when it is missing.
- **AC-001-3** The `.tga` has an 18-byte header, 2048 × 2048, 32 bits, uncompressed, rows from bottom to top, order B G R A, alpha 255. Size: exactly 16,777,234 bytes. *Since spec 016, an aircraft that wears 4096 or more in the game gets 4096 × 4096.*
- **AC-001-4** The same project gives the same bytes twice.
- **AC-001-5** `paint` with `only` gives the same result as a full repaint.
- **AC-001-6** Merging a paint layer into the one below changes no pixel by more than 1 level.
- **AC-001-7** `readPanelLines` rejects a file that is not 32-bit, not square, or is the colour sheet, each with its own error.
- **AC-001-8** The package imports nothing from Angular or the DOM. A lint rule enforces it.
