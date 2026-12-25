# 003 Base and camouflage

Two layers. Screens `02` and `03`. A new skin has only the base, and the camouflage is added (spec 023).

## Camouflage
- **Schemes.** Six Eastern, six Western (`data/schemes.json`). A scheme sets pattern, colours, size, underside colour and underside edge together. Opens on the platform's side.
- **Patterns.** Twelve. Choosing one gives a random variation; choosing it again gives another. **Variation** shows the seed so a design can be repeated. R shuffles.
- **Size** 40 to 250 %. **Colours**, one picker per colour, with **Reset** to the scheme's colours, or the pattern's if no scheme was used. **Area**. **Opacity**.
- **Cover the underside too**, off by default.

## Base
- Eight ready colours and one of your own. It shows wherever the layers above do not reach.
- **Underside in its own colour**: on or off, colour, six edges (Straight, Curved, Wavy, Zigzag, Stepped, Ragged) with height, depth, length, soft edge and variation. Depth is hidden for Straight; length and variation for Straight and Curved. Reset.

## Layers
Rows show a thumbnail, name, note and an eye. The selected row shows arrows to move it; rows can also be dragged. Base stays at the bottom and cannot be hidden.

## Acceptance
- **AC-003-1** The same scheme, seed and size give the same aircraft on any computer.
- **AC-003-2** A pattern crosses from fuselage to wing without a cut.
- **AC-003-3** Hiding the camouflage leaves the base and its underside.
- **AC-003-4** The underside colour never shows on skin that faces up, nor as thin lines on the top.
- **AC-003-5** Going back to a pattern finds its seed and colours as they were.
- **AC-003-6** Changing a colour shows in 100 ms; pattern, seed or size in 400 ms.
