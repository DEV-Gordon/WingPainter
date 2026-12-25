# 015 Pictures of the skin

Accepted by Carlos on 2026-12-24 and done on 2026-12-25. It does not depend on specs 013 and 014.

A clean picture to show a skin to other people, without the panels of the editor in the way.

## How it goes
**Take a picture**, in the header next to How to install, opens a dialog with a live preview. It opens ready: three quarters, 1920 × 1080, grey, with its label. Whoever changes nothing presses **Save picture** and is done.

| Setting | Choices |
|---|---|
| Angle | Three quarters from the front, three quarters from behind, side, top, below, **As I have it now** (only from the 3D mode), and **Four views** |
| Side | Left or right, for the angles that have one |
| Background | Hangar grey, light, a colour, or none, which is transparent |
| Size | 1920 × 1080, 1080 × 1080, 3840 × 2160 |
| Label | On or off. The name of the skin, the name of the aircraft, and "Made with WingPainter" in small letters |

- **Save picture** gives a PNG called like the folder of the skin and its angle: `Red_Devil_three_quarters.png`.
- **Copy** puts it on the clipboard, to paste it somewhere else. Where the browser cannot, the button is not there.
- The aircraft always fits whole, with the same room around, except in As I have it now. The label has a strip of its own below, so it never covers the aircraft; in As I have it now it goes over the picture.
- **Four views** is one sheet with left, right, top and below, all at the same scale.
- The choices are remembered. The name of a skin without one is left out of the label.

## What it shows
The aircraft as in the editor, with the light and shadows of the 3D mode in every angle, and with the full skin of the editor, 2048 × 2048 for each texture. If that is still being painted, the picture waits for it and says so. Hidden layers stay hidden. No frame of a selected mark, no brush ring, no outlines.

A picture of 3840 × 2160 has sharper edges, not more detail in the paint: there is no more in the skin of the editor.

## Whole turn
The last step, and only if it turns out well: a video of the aircraft turning once, 1280 × 720, 8 seconds, recorded in the browser. It shows its progress and can be cancelled. Where the browser cannot record, it is not offered. If it does not reach its acceptance criterion, it is left out and the rest is still done.

**Save whole turn** is next to the other two buttons. It takes the background and the label that are chosen; without a background it uses the grey one, because a video has no transparency. The file is a WebM, which is what browsers can make without another program, and the last picture is one step before the first one, so it can go round and round. It is not recorded while it is watched: each picture is drawn and packed in its turn, so a slow computer takes longer but does not skip any.

## How it is made
- The viewer gets one function: draw this angle, at this size, on this background, and return the pixels. It uses the shape and the textures that are already on the graphics card, on a target of its own, so the editor does not blink. Size and camera of the editor do not change.
- The size has the limit of the graphics card. Large pictures are drawn in pieces, so 3840 × 2160 fits in all of them.
- The label and the sheet of four views are put together in a canvas, with the fonts of the app.
- Making a picture never changes the project.

## Rules
- The picture is made on the computer of the user and goes only where they put it. The app uploads nothing and has no buttons of other sites.
- It shows the shape that is in the user's game, like a screenshot. The pictures of this repository and of the site still show only our own models (`docs/legal.md`).
- The name of the game is not on the label.

## Not here
Scenery, clouds, effects, landing gear, weapons, moving the light, and a gallery.

## Order of work
1. The picture in the viewer, the angles, and saving.
2. The dialog, with background, size, label and copy.
3. Four views.
4. The whole turn, if it turns out well.

## Acceptance
- **AC-015-1** From the editor to a saved picture: two clicks.
- **AC-015-2** The file has exactly the size that was chosen, in the three sizes, and the aircraft is whole in every angle, with invented aircraft that are long, wide and tall.
- **AC-015-3** A picture of 1920 × 1080 takes under 1 s once the full skin is painted, and one of 3840 × 2160 under 3 s.
- **AC-015-4** Transparent means transparent: nothing behind the aircraft, and no dark or light edge around it.
- **AC-015-5** Colours are those of the 3D mode for the same angle.
- **AC-015-6** As I have it now shows the same point of view as the editor. Afterwards the editor is as it was: view, selection and undo.
- **AC-015-7** The four views have the same scale, and each one is what its name says.
- **AC-015-8** The label holds any name, also a long one or one in Cyrillic, without going out of the picture.
- **AC-015-9** No request leaves the page. Copy and Save work with the keyboard and with a finger.
- **AC-015-10** Twenty pictures in a row do not make the memory grow.
- **AC-015-11** The whole turn starts and ends in the same place, without jumps, and is under 15 MB.
- **AC-015-12 (Carlos)** One picture pasted where he usually shows his skins, and it looks good.
