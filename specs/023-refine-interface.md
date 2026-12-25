# 023 Refine the interface

Approved by Carlos on 2026-12-25, all 17 points and the ways to look, before the first release. Numbers in brackets are those of the list he approved.

A skin starts empty and grows with what the user adds. What can be done with a layer is on the layer. And the whole looks like a tool, not like a toy.

## A skin starts with the base (14, 9)
- A new skin has one layer: **Base**.
- While there is nothing else, the settings of the base begin with **Start with**: Camouflage, Skin from your game, Paint layer. One click adds it and selects it.
- **+** becomes **Add**, with its word. Its menu has everything: Camouflage, Skin from your game, Paint layer, Numbers, Text, Image, Weathering. What a skin can have only once, and already has, is off.
- What is added goes to its usual place: weathering on top, then images and text, numbers, paint, camouflage, the skin of the game and the base.
- Camouflage comes with the first scheme of the side of the aircraft, as today. Numbers come with a number, so that something shows.
- The automatic name of a skin with only the base is the name of the aircraft: **Su-25**. With a camouflage it is the one of today, **Su-25 Tactical**.
- The skins and the project files of before open as they were, with all their layers.

## Every layer (13, 2, 8, 16)
- **⋯** on the row of the layer, and the right button on it, open its menu: Rename, Duplicate, Merge down, Show only this layer, Delete. What a layer cannot do is not in its menu: only paint layers have the first three.
- **Delete** takes away any layer except the base. The Delete key does the same while the row has the focus. It is one step of undo, and nothing asks "are you sure".
- What a layer had comes back with undo. Added again later, it starts new.
- **Show only this layer** shows it on the bare base. It is a way to look: it does not change the skin, its picture or the download. A line over the aircraft says so, with **Show all**. Adding, deleting or choosing another layer ends it.
- **Dragging a layer:** a line shows where it will fall, and the layer that moves is dimmed. Where it cannot go, there is no line. With fingers and keys, the arrows of today stay.

## A skin of the game with camouflage over it (15)
- Choosing a skin of the game shows it at once, without a question.
- Camouflage that is added over it comes at 50 % of opacity, so both show.
- If there already was a camouflage that hid it, that one goes to 50 % in the same step, and one line says it.
- With a skin below, the camouflage panel begins with **Opacity** and **Area**, which are what mixes them.
- **Hide camouflage** and **Keep both** go away from here. They stay for paint layers.

## Shapes (1)
The list of shapes of a layer gets what images already have: hide, move up and down, and duplicate. A copy comes a little to one side, selected. A shape that goes with the aircraft, like the wing tips, makes its copy in the same place. Moving is among the shapes: the strokes between them stay where they are.

## Faster to use
- **Exact values (5).** The number next to a slider can be written, in the unit it shows. Enter or leaving it accepts; Escape takes it back. What is out of range goes to the nearest end.
- **Recent colours (6).** The last six that were used in this browser, next to the quick ones, for every place with quick colours. A colour counts when it paints something, not while it is being looked for.
- **Zoom (3).** **+** and **−** next to Reset view, in the three modes.
- **File menu (4).** My skins, and Duplicate this skin, which opens the copy and leaves the original as it is.
- **Keys (7).**

| Key | Does |
|---|---|
| 1, 2, 3 | 3D, Views, Texture |
| Ctrl+D | Duplicate what is selected: a shape, an image or a paint layer |
| H | Hide or show the panels |
| D | Day or Flat light. It was going to be L, but that is the line of the paint layers |
| ? | The list of keys, also in the File menu |

## More room (10, 11)
- **Hide panels**, next to Reset view, leaves the aircraft, the modes and the line below. The brush that was chosen still paints. The same button brings them back.
- The parts of a long panel fold with their title: Schemes, Pattern and Colors in the camouflage, and those of the shapes. What was folded stays folded in this browser. Nothing starts folded.

## Ways to look (12, and a note of Carlos on 2026-12-25)
A button **Look** next to Reset view, in 3D, opens a small panel over the aircraft.

| Choice | Options |
|---|---|
| **Light** | **Day**, the one of today. **Flat**, without light or shadows: the colours are exactly those of the file. **Sunset**, low and warm. **Overcast**, soft and without shadows. **Night**, dark and cold, to see what still shows |
| **Sun** | Around the aircraft and height, with Reset. Only in Day and Sunset |
| **Show** | **Paint**, the one of today. **Shape**, all in one grey, to see the aircraft without its paint. **Same paint on both sides**, which marks where left and right share the texture and a text would read backwards |
| **Part outlines** | The edges of the parts of the texture, over the aircraft. The Texture mode has them today |
| **Background** | Hangar grey, dark, light, sky blue |

- **D** goes between Day and Flat, the change that is used most.
- It is only for looking: nothing of it is in the skin nor in the download.
- It is remembered in this browser, except **Show**, which is always Paint when an aircraft opens.
- Pictures and the video (spec 015) come out with the light that is on, and always with the paint. Their background is still chosen in their window.
- Views and Texture are flat already and do not change.

## Colours of the interface (17)
What looks like a toy today: a large mustard button, blue in every grey, and bold text everywhere.

- **Greys without blue**, darker, so that the only colour on the screen is the one of the skin.
- **A quiet accent**, a pale bone colour instead of mustard. It still marks two things only: the main action and what is selected.
- **The main button** is as high as the others. The large one of the first screen shrinks to its text.
- **Bold** only for titles and for what is selected.
- Behind the aircraft, a neutral grey that does not change how its paint is seen.
- The light look follows the same rules.

The values go in `docs/design.md` and in one place of the code, so changing them again is quick. Every text keeps a contrast of 4.5 to 1.

## Not here
The colours of the camouflages, groups of layers, several layers of numbers or of camouflage, blending modes, clouds and scenery, the shine and the relief of the game, and a history of steps to choose from.

## What it changes
| Where | Change |
|---|---|
| 003 | A new skin no longer comes with camouflage |
| 017 | The question about the camouflage goes away |
| 020 | AC-020-1 takes up to five clicks with a camouflage, and the name of a bare skin changes |
| `design.md` | Colours, use of bold, and the header |
| D04 | It stays. This is the second time it is applied |

## Tasks
1. Layers that can be missing: engine, project, saving, names and "Use on another aircraft".
2. Start with the base, Add, and the menu of a layer.
3. The skin of the game with camouflage.
4. Dragging, and show only one layer.
5. Shapes, exact values, recent colours, zoom, File and keys.
6. Hiding panels, folding, and ways to look.
7. Colours, with the pictures of the README again.

## Acceptance
- **AC-023-1** A new skin has only the base. From an aircraft to a downloaded skin with camouflage: five clicks at most, without writing.
- **AC-023-2** Every kind of layer can be added, deleted, brought back with undo and added again, and the three modes and the download agree each time.
- **AC-023-3** Skins and project files of before open with every layer and paint the same.
- **AC-023-4** A skin of the game shows as soon as it is chosen, also if a camouflage hid it. Camouflage that is added over it lets it show, and one undo takes back each step.
- **AC-023-5** While a layer is dragged, the line is where it falls, and there is none where it cannot go.
- **AC-023-6** Show only this layer does not change the project, its picture or the download.
- **AC-023-7** A shape can be hidden, moved, duplicated and brought back, and the download agrees.
- **AC-023-8** A written value gives the same as the slider, in English and in Spanish. One that makes no sense changes nothing.
- **AC-023-9** The last six colours that painted are there the next day, without repeating.
- **AC-023-10** A copy from File is another skin: changing it does not change the original.
- **AC-023-11** Every key of the list does what it says, and none acts while the user writes.
- **AC-023-12** With the panels hidden the aircraft takes their room, the brush paints and the button to bring them back is there, also with fingers.
- **AC-023-13** No way to look changes the project or one pixel of the download. In Flat, a point of the aircraft has the same colour as its texel in the file.
- **AC-023-14** Everything new works with the keyboard and with fingers, nothing is cut on a tablet, and axe finds nothing serious in both looks and both languages.
- **AC-023-16** Same paint on both sides marks the places where the two sides share texels, and no other.
- **AC-023-15 (Carlos)** By eye: it no longer looks like a toy.
