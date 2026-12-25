# 017 Start from a skin

Accepted by Carlos on 2026-12-24. It comes after spec 016, so that a skin of 4096 keeps its sharpness.

The user takes a skin that is already in their `UserSkins` folder and changes it: paints over it, puts numbers and images on it, makes it older or greener. Only from there. The app never takes pictures out of the packs of the game.

## What can be in that folder
- **Templates.** In Customization, the wand next to User skin writes `template_<file>`, with the paint of the aircraft. This is the way the game itself gives its paint to people who make skins.
- Skins the user made, with this app or another.
- Skins they downloaded.

Checked on 2026-12-24 in four templates: `.tga`, 32 bits, uncompressed, opaque, at the size of the aircraft in the game. It is the format of our own downloads. One of them holds a drop tank of the "Red Devils", so the wand seems to write the skin that is being worn, and not always the first one. **To be confirmed in the game.**

## How it goes
1. In the editor, **+ → Skin from your game**. It lists what is in `UserSkins` for the aircraft that is open, with a small picture and the name of its folder. If there is nothing, it explains the wand in three steps, like the panel lines (spec 007).
2. Choosing one puts it as a layer right above the Base, called like its folder. A notice says that the camouflage covers it, with **Hide camouflage** and **Keep both**.
3. Everything else works on top: paint, numbers, images, shapes, weathering.

Without the folder of the game, or where the browser cannot remember it, the user can choose the folder of the skin, or its `.tga`.

## The layer
| Setting | Range |
|---|---|
| Opacity | 0 to 100 % |
| Brightness, contrast, saturation | From -100 to 100 |
| Tint | A colour, and how much |

One for each project. It can be hidden, replaced and deleted, but it stays right above the Base. It covers the whole sheet of the aircraft, also wheels, intakes and nozzles, because the skin brings them painted.

It is a flat picture. A number that is already drawn on it can be covered, not moved, and its camouflage cannot be changed for another one. The panel says so in one line.

## Whose it is
The first time, before the list shows:

> **These skins have an author.** Changing one for yourself is fine. Do not share or sell the result unless its author lets you. Do not use skins bought on the market.

With **I understand**. The download dialog reminds in one line while the skin has this layer.

The app cannot tell a skin of the market from any other: the file does not say where it comes from. This is a notice, not a lock, and no text of the app may say otherwise.

## What is kept
- The picture stays in this browser, with the project, like the panel lines. It is counted and deleted with the skin.
- A project file does not hold it. It keeps its name and its settings, and whoever opens the project is asked for that skin. Until then the layer is empty and everything else shows.
- "Use on another aircraft" (spec 014) leaves this layer behind and says so. Aircraft that share the model and the texture can wear it.

## How it is made
- **Reading.** The `.blk` of the folder says which texture each file replaces, so the app knows the aircraft and the texture without trusting names. It accepts `.tga` of 24 and 32 bits, plain or packed, and `.dds` in the usual formats (BC1, BC3, BC7). A file is not trusted: size and side are limited, up to 8192. Textures of tanks and weapons are ignored.
- **Engine.** This layer is the only one that is read by texel and not by point. The picture already has its shadows, so the shade of the map is not put on it twice. Without other layers on top, the colours that come out are the ones that went in.
- **Size.** The picture is brought to the size of the download, and to those of the editor. When it is the same, no pixel is touched.
- **Project.** A new kind of layer in the format. If spec 013 has not made version 3 yet, this one does.

## What it changes
| Where | Change |
|---|---|
| Constitution, 2 | One exception: a skin the user brings is a picture of the sheet |
| `legal.md` | A row for the skins of the user, and the rule about the packs of the game |
| Decisions | D29 |

## Not here
Reading skins from the packs of the game, a list of the skins of the game, moving or erasing what is drawn on the picture, taking the camouflage out of it, and the relief of the skin (`_n`), which spec 007 uses for the lines.

## Acceptance
- **AC-017-1** From the editor to a template as a layer: three clicks, once the notice was accepted.
- **AC-017-2** With this layer alone, without settings, the `.tga` has the same colours as the original at the same size, in every texel.
- **AC-017-3** Paint, numbers and weathering on top look the same in the three modes and in the download, and what is not covered stays as in the original.
- **AC-017-4** The list has only the skins of the aircraft that is open, also when the name of the folder says something else.
- **AC-017-5** A damaged file, one that is too large, one of another aircraft and one of an unknown format each say what happened, and the project stays as it was.
- **AC-017-6** The project file holds no picture. Opened without it, the layer asks for the skin, and everything else shows.
- **AC-017-7** The first time, nothing shows before the notice is accepted. The reminder is in the download.
- **AC-017-8** Nothing is written in the folder of the game and no request carries anything of the skin.
- **AC-017-9** Moving a setting of the layer shows in under 100 ms in the preview.
- **AC-017-10** Deleting the skin frees the room of its picture.
- **AC-017-11 (Carlos, in the game)** With a skin that is not the first one, press the wand and see which one it writes. Then a template with a number and dirt added, seen in the game: only that has changed.

## Decided when it was made (2026-12-25)
- The list opens in a window of its own, from **+** and from **Replace** in the panel. Templates come first.
- A skin that fits but cannot be used is in the list with the reason: its `.tga` is damaged, or is not in its folder.
- The project format stays at version 3. An app from before this spec says that a file with this layer is damaged.
- Another skin in its place keeps the settings of the layer.
- An aircraft with two textures can wear a skin that changes only one. The other one shows the base.
- By hand, the files can be chosen with their `.blk`, and then the aircraft is checked. A `.tga` alone goes by its name, if that says something. If not, the user knows, and the window says so.
- The panel says what the picture takes in the browser. If there is no room to keep it, it works for that visit and says so.
- What the skin has where no aircraft shows is copied as well, so that the sheet comes out whole.
- A tint keeps how light each point is.
- BC7 was compared with what a graphics driver draws, in every mode. BC1 and BC3 can differ by one level, which their format allows.
- Four real templates came out of a sheet of 2048 as they went in, texel by texel. Three of them are of 4096 and were made smaller first. At 4096 it was tried with an invented one.
