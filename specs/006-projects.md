# 006 Projects

## Saving
The project saves itself 400 ms after the last change, with its images and the panel-line file, in IndexedDB. Behind a `ProjectStore` interface, so a server could replace it. Several skins for each platform, each with its address (spec 019).

## History
Undo and redo, 60 steps. Dragging a slider or a mark is one step. A stroke is one step. New skin and Open project leave the skin that was open in My skins, so nothing is lost by accident (spec 019). Only where the browser cannot save are they steps of undo.

## Project files
**Save project file** (Ctrl+S) writes `<name>.wingpainter`: a ZIP with `project.json` (see `schemas/project.schema.json`) and `images/<id>.png`. The game's `_n` file never goes in. **Open project file** also works from the first screen, and opens the right platform.

Treat a project file as untrusted: check it against the schema, limit every number, ignore unknown fields, refuse more than 100 MB or 200 entries, and never use its text as markup. A newer version says "made with a newer version of WingPainter".

## Version 1
The prototype saves `<name>.wingpainter.zip` (older ones, `.artplane.zip`) with `{ artplane: 1, aircraft, doc }`. Read it and turn it into version 2. `upgrade()` and `clean()` in the prototype's `editor.js` describe every field.
| Version 1 | Version 2 |
|---|---|
| `aircraft` | `platform` (same id) |
| `order`, `hidden`, `opacity` | order and fields of `layers` |
| `belly`, `under`, `paint` | `base.underside`, `base.underside.color`, `base.color` |
| `Insignias` | layer `marks` |
| stroke `t c r s a m b k p` | `tool color radius softness strength bothSides tip tipSeed path` |

## Acceptance
- **AC-006-1** Closing the tab in the middle of a change loses at most one second.
- **AC-006-2** Save, new skin, open: the project is identical.
- **AC-006-3** The golden projects open and paint their golden sheets.
- **AC-006-4** A damaged file, an image renamed to `.wingpainter` and a file with huge numbers give a message and leave the current skin alone.
- **AC-006-5** With storage blocked or full, the editor works and says that it cannot save.
- **AC-006-6** Sixty changes undone and redone end in the same project.
