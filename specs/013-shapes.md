# 013 Shapes

Accepted by Carlos on 2026-12-24.

Straight wing tips, a coloured rudder, a ring or a warning sign, without a steady hand. The user says what and how large; the app draws it exactly. A shape is not a stroke: it keeps its measures, so it can be moved, turned, resized and recoloured later.

## Where it is
One more tool in the paint layers, **Shapes** (key S), next to Brush and Line. It opens a panel with three groups: **On the aircraft**, **Draw** and **Signs**. Everybody who does not press it sees the same editor as before.

A shape lives in its layer in the order it was made, together with the strokes: a brush or the eraser used later goes over it. The panel lists the shapes of the layer. The one that is selected shows its settings, a frame on the skin, and **Delete**.

## On the aircraft
One click and it is there, symmetrical. The place comes from the measures of the platform, so it needs no aiming.

| Shape | Settings |
|---|---|
| Wing tips | Width |
| Fin tip | Width |
| Nose | Length. Also **Top only**, for a dark panel in front of the canopy |
| Band | Around the fuselage, or across the wings. Place, width, angle |
| Stripes | The same, with how many, and two colours |
| Leading edges | Width. Wings, fin or both |
| Control surfaces | Rudder, elevators, ailerons, flaps. Each one whole |

- Widths go by the inch, on the surface of the aircraft. Edges are straight, not parallel to the pixels of the sheet.
- A wing tip is cut along the airflow. With twin fins, both get theirs.
- What an aircraft does not have is not offered: a delta wing has no elevators.

## Draw
Rectangle, ellipse, ring, triangle and polygon of 5 to 8 sides.
- Drag from corner to corner. **Shift** makes a square or a circle, **Alt** starts from the centre.
- Fill, border or both, each with its colour. Width of the border, rounded corners for the rectangle, soft edge.
- It is laid on the skin from the direction it faces, like a mark (spec 005): it crosses from part to part and does not go through to the other side of a wing.
- Then the frame moves it, and settings give the exact width, height and angle.

The Line tool gets **Shift** too: angles of 15° on the screen.

## Signs
Hazard stripes, arrow, rescue triangle, ejection seat triangle, walkway outline, and short stencil texts: NO STEP, RESCUE, DANGER, or the user's own. A click places one; then it moves, turns and changes size like a drawn shape. We draw all of them: none comes from the game or from a real manual.

## For all of them
- Colour, strength, and **Paint both sides at once**. A sign with text reads properly on both sides. Where both sides wear the same paint, the notice of spec 005 shows here too.
- Work in 3D, Views and Texture, with a finger and with the keyboard: arrows move the selected shape, with Shift faster.
- Dragging or moving a slider is one step of undo.
- Intakes, nozzles and sensors stay as they are (D10).

## How it is made
- **Engine.** A shape is a new kind of entry in `strokes`: what it is, its measures in metres and its place in space (D09). A function says how much of a 3D point it covers, with an edge of one texel, so it is sharp at any size. No pixels are stored.
- **Project.** Version 3 of the format. Versions 1 and 2 open the same as today.
- **Control surfaces.** The map only knows wing, fuselage and tail. The model names its parts, so reading an aircraft also writes which control surface each texel is, in bits of the map that are free. The kept aircraft are read again once, when the folder of the game is there. Until then, and on maps made before, that row is not offered and everything else works.
- **Leading edges and tips** need the outline of the wing and of the fin. It is worked out from the maps when the aircraft opens (`packages/engine/src/outline.ts`), not kept in the platform as this spec first said. That way it is also there for an aircraft that was kept before, without the folder of the game.
- **A shape on the aircraft** takes those measures with it when it is made, so an old project does not change if the outline is worked out better one day.
- **Merged layers** keep their shapes and paint them the same, but they are no longer in the list.

## Order of work
1. Engine and project: the entry, and the shapes on the aircraft. Panel, list and settings.
2. Draw, and Shift in the Line tool.
3. Control surfaces: measuring, map, and the test on the installed game.
4. Signs.

Each step can be used by itself.

## Not here
Freehand polygons and curves, masks, drawings of the user's own as shapes (that is spec 005), and snapping one shape to another.

## Acceptance
- **AC-013-1** From an empty paint layer, painted wing tips take two clicks: the tool and the shape.
- **AC-013-2** The edge of a wing tip and of a band is straight: no point of it is more than 1 cm or one texel, whichever is larger, from its plane. Left and right match.
- **AC-013-3** A circle drawn on the side of the fuselage is round seen from that side, within 2 %.
- **AC-013-4** Colour, measures and place of a shape change after closing and opening the project, and the strokes above it stay above.
- **AC-013-5** A shape on top of a wing does not stain the underside. A band goes all around.
- **AC-013-6** The same shape looks the same in the three modes and in the download, also on a second texture.
- **AC-013-7** With 200 shapes and 500 strokes, dragging a shape stays under 33 ms for each frame (95th percentile).
- **AC-013-8** Projects of versions 1 and 2 open and paint the same. A damaged shape in a file is refused with a message.
- **AC-013-9** Whole control surfaces on an invented model: the rudder is painted to its hinge, and the fin is not. On the installed game, every model that names those parts gives them.
- **AC-013-10** Everything can be done with the keyboard only, and with a finger.
- **AC-013-11** A sign with text reads properly on both sides.
- **AC-013-12 (Carlos, in the game)** One skin with wing tips, a coloured rudder, a band on the fuselage and a sign.
