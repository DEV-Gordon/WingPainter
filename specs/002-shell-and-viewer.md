# 002 Shell and viewer

Choose an aircraft and see it, turning, with its default skin.

## Screens
- **Choose an aircraft** (`01`), as it was until spec 019 changed the list: list on the right, large view on the left with name, span, length and countries.
  - The list comes from `data/catalog.json`: 159 platforms, 405 aircraft. Each row says how many aircraft it covers, its ranks and its state: Ready, "2 ready, 8 to test", or Planned.
  - Search finds platforms, aircraft and file names, ignoring spaces and hyphens: "fa18c" works. Filters for category, country and rank (VI to IX). Order: ready first, most aircraft, name.
  - Choosing a row opens it and lists its aircraft with country, rank and state. A planned one says that its model is not ready and cannot be painted.
  - With a saved skin, the button says **Continue <name>**, and **Delete** next to it asks before erasing. It erases the skin and the images only it used.
- **Editor** (`02`): header, layers, viewer, settings. In this spec the panels can be empty.

## Viewer modes
- **3D.** A real mesh, textured with the painted sheet. Drag to turn, right-drag or two fingers to move, wheel or pinch to zoom, double-click to look at a point, Reset view. It also goes upside down and on its side (spec 018). Start from the front right, as in the screens.
- **Views.** Left, right, top and bottom at once, orthographic, over a grid. Clicking a name enlarges that view and back.
- **Texture.** The flat sheet with optional part outlines.

All three use the same painted texture. Views are four orthographic cameras on the same mesh.

## How it fits together
- The worker paints a 1024 × 1024 texture; the main thread uploads it. When the user stops for half a second, paint at 2048 and swap it.
- Paint skin with a matte material and soft light: key light from above, a little from the front, shadows from the aircraft on itself. Glass is smoked and slightly shiny. Metal is dark and matte. No reflections of an environment, no bloom.
- `viewer.glb` has one mesh per texture (`paint`, `paint-2`…), `glass`, and `dark` (may be missing). What is never painted, such as wheels and nozzles, is in the sheet itself. Texture v runs from the top of the sheet: set `flipY` accordingly and check it with the golden sheet.
- A click must return a point, its normal and the texel. Use `three-mesh-bvh`.
- Platforms load through a `PlatformCatalog` interface. It reads `public/platforms/index.json` and each `platform.json`; only the maps of the aircraft that is opened are downloaded.

## Acceptance
- **AC-002-1** From the first screen to a turning aircraft in two clicks.
- **AC-002-2** With the golden sheet as texture, a marker painted at x = 5, z > 0 shows on the right side of the nose. Left and right are not swapped.
- **AC-002-3** Turning stays at 60 fps on integrated graphics; nothing is drawn while nothing changes.
- **AC-002-4** Leaving the editor frees textures, meshes and the worker. Ten round trips do not grow memory by more than 10 %.
- **AC-002-5** If WebGL 2 is missing, the page says so and names a browser that works.
- **AC-002-7** With filters USA and VIII, and with the search "fa18c", the list matches the catalogue.
- **AC-002-8** Deleting a skin leaves the others, and an image both used, in place.
- **AC-002-9** An aircraft with two textures shows both painted, and the Texture view can switch between them.
- **AC-002-6** Light and dark match `docs/design.md`, and the choice is remembered.
