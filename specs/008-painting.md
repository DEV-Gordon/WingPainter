# 008 Free painting

Screen `07`. As many as 8 paint layers, each with its own strokes.

## Layers
**+ → Paint layer** creates one above the camouflage (or above the paint layer in use) and opens its tools. It can be renamed, moved, duplicated, cleared, deleted and merged with the paint layer right below.

If the camouflage shows below, a notice says so, with **Hide camouflage** and **Keep both**. If the camouflage is above, the notice says it covers the layer.

## Tools
| Tool | Key | Notes |
|---|---|---|
| Brush | B | Eight tips, and those that the user makes (spec 021) |
| Airbrush | A | Soft and grainy |
| Line | L | Straight on screen, laid on the skin. Uses the tips |
| Eraser | E | Only this layer. Uses the tips: Chips shows the paint below |
| Fill | F | Whole aircraft, wings, fuselage or tail |
| Pick colour | I | Then goes back to the last tool |

Tips: Round, Dry brush, Sponge, Splatter, Chips, Scratches, Streaks, Grime. Size from 1 in to 6 ft, `[` and `]` change it. Soft edge (Round only), strength, **Paint both sides at once**. Colour picker plus quick colours taken from the skin.

## Behaviour
- The left button paints, also when it starts outside the aircraft. The right button moves the view.
- A ring on the skin shows the real size of the brush.
- A stroke that jumps from one part to a distant one behind it is cut, not joined.
- Works in 3D, Views and Texture.
- While drawing, repaint only what changed.

## Acceptance
- **AC-008-1** A stroke from the fuselage to the wing has no cut, and shows the same in the three modes and in the download.
- **AC-008-2** Painting the top of a wing does not stain the underside.
- **AC-008-3** Frames stay under 33 ms (95th percentile) with 500 strokes in the project.
- **AC-008-4** Undo removes one stroke.
- **AC-008-5** Merging two layers, with opacity and eraser strokes, does not change the picture.
- **AC-008-6** Three thousand strokes save, open and download.
- **AC-008-7 (Carlos, in the game)** A skin made only with paint, with the camouflage hidden.
