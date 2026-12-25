# WingPainter

Paint aircraft skins for War Thunder in your browser, on the aircraft itself, and download a folder ready for `UserSkins`. Free, no account, no Photoshop.

> **In development.** The app works, and is built from the specs in this repository. There is no public site yet.

![The first screen: our own Su-25 in camouflage, the button that finds the game, and the list of aircraft](docs/images/choose-aircraft.png)

![Our models of the Su-25, F/A-18A, F-35A and F-84F, wearing test camouflage](docs/images/own-models.png)

*Our own models, drawn from published plans, with test camouflage.*

## How it works
1. **Find your War Thunder.** Choose the folder of your game. It is only read, and nothing leaves your computer.
2. **Choose an aircraft.** The list has 405 aircraft of rank VI and up, and shows the shape of each one as soon as you choose it. Getting one ready to paint takes a few seconds, only the first time.
3. **Start with what you like**: a camouflage, a skin from your game or free paint. Add the rest when you need it.
4. **Name it and download.** You get a ZIP with one folder per variant.
5. **Unzip it** into `War Thunder/UserSkins`, refresh the list in Customization and pick your skin.

## What you can do
![The editor: layers on the left, the aircraft in the middle, the settings of the camouflage on the right](docs/images/editor.png)

![The five panels of the editor: camouflage, base, numbers, weathering and free painting](docs/images/panels.png)

| Layer | What it does |
|---|---|
| **Camouflage** | Twelve schemes, Eastern and Western, and twelve patterns: woodland, splinter, digital, tiger and more. Change the colours, the size and the variation |
| **Base** | The colour below everything, with the underside in its own colour and six kinds of edge |
| **Numbers** | Up to six characters in twelve fonts, on the nose, tail, wings or anywhere you click |
| **Images and text** | Your own pictures and lettering, which cross from one part of the aircraft to the next |
| **Weathering** | Soot, fading and dirt. Panel lines are optional and need a file that your own game writes |
| **Paint** | Brush, airbrush, line, eraser and fill, with eight tips and those you make from an image. Up to eight layers, and both sides at once if you like |
| **Shapes** | Wing tips, bands, stripes, leading edges and whole rudders with one click. Rectangles, circles and polygons, and signs with your own text |
| **Skin from your game** | A skin that is already in your `UserSkins`, below everything else. It is always right above the base |

A new skin has only its base, and you add the rest. Every layer can be hidden, moved, edited, shown alone or deleted at any time, and every change can be undone.

**Look** changes how you see the aircraft, never the skin: daylight, sunset, night, or flat, with the exact colours of the file. It also marks where both sides share the same paint.

![The download window: the name of the skin and the variants to include](docs/images/download.png)

The aircraft in the pictures is our own model. In the app you see the one of your game.

## Why the paint has no cuts
The game's texture is a sheet with the parts of the aircraft scattered over it. Paint on that sheet and a stripe breaks at every joint.

WingPainter paints in space instead. A map says which 3D point of the aircraft each pixel of the sheet belongs to, and every colour is worked out from that point. A pattern or a stroke goes from the fuselage to the wing without a cut, and one design fits every variant of the same shape.

## Your files stay with you
There is no server. Your images, your projects and the files of your game never leave your browser. No accounts, no analytics, no trackers.

## Status
| Step | State |
|---|---|
| Prototype: paints and downloads | Works. Checked in the game with the Su-25, the F/A-18A and the F-35A |
| Specs for the app | Written |
| Engine (`packages/engine`) | Done, checked against the prototype |
| Choosing an aircraft and turning it any way in 3D (`apps/web`) | Done |
| My skins: several for each aircraft, with their pictures | Done |
| Camouflage, base and layers | Done |
| Download, ready for `UserSkins` | Done, to be checked in the game |
| Numbers, images and text | Done, to be checked in the game |
| Undo, saving and project files | Done |
| Layers that are added and deleted, ways to look, and a more sober interface | Done |
| Weathering | Done |
| Free painting | Done, to be checked in the game |
| Shapes | Done, to be checked in the game |
| Your own brush tips | Done, to be checked in the game |
| Taking a skin to another aircraft | Done, to be checked in the game |
| Starting from a skin that is already in `UserSkins` | Done, to be checked in the game |
| Pictures and a video of the skin, to show it | Done |
| English and Spanish, with a button | Done |
| Tablets, keyboard and screen readers | Done, to be tried on a real tablet |
| Aircraft from the user's own game (`packages/game-files`) | Done, to be checked in the game |
| Public site | Ready to build, with nothing of the game in it |

The order of work is in [`specs/000-roadmap.md`](specs/000-roadmap.md).

## The prototype
`reference/prototype/` holds its code, to read and to port. **It does not run from a copy of this repository:** it stops at "No aircraft found". The maps of the aircraft are made from the game's models, so they are not published. Neither are its full screens and some test results, for the same reason.

## Try it
You need Node 24.

```
npm install
npm run dev
```

Open http://localhost:4200. It has the whole catalogue. To paint, press **Find my War Thunder** and choose the folder of your game, usually `Steam/steamapps/common/War Thunder`.

`npm run build` leaves the site in `dist/web`, for any static host. It fails if it holds anything of the game.

## Stack
Angular 22 and TypeScript, Three.js for the viewer, and a painting engine with no framework that runs in a worker. Static files only.

## Folders
| Folder | What it holds |
|---|---|
| `docs/` | [Rules](docs/constitution.md), [decisions](docs/decisions.md), [design](docs/design.md) and [legal notes](docs/legal.md) |
| `apps/web/` | The site: catalogue, viewer and editor |
| `packages/engine/` | The painter, in TypeScript: position map in, coloured sheet out |
| `packages/game-files/` | Reads an aircraft from the files of the game and measures it. GPL-3 |
| `specs/` | What to build, in order |
| `own-models/` | Our own aircraft models, drawn from plans |
| `reference/` | The code of the prototype |
| `data/` | Schemes, patterns and the catalogue of aircraft |
| `schemas/` | Shape of a project file and of a platform |
| `tests/golden/` | Results the new engine must reproduce |
| `public/` | Fonts, drawings and licences the app ships |
| `tools/` | What runs after a build: the check of its contents, the content policy and the worker for no network |

## Credits and licences
- **Code:** MIT, see [`LICENSE`](LICENSE), except `packages/game-files`, which is GPL-3: its decompressor and readers come from [WT Skin Studio](https://github.com/Leo-romeo/WTSkinStudio), which ported the readers from Dagor Asset Explorer. The app as it is published is GPL-3, see [`public/licences/gpl-3.0.txt`](public/licences/gpl-3.0.txt).
- **Drawings** in `public/img/` and `reference/prototype/img/`, not covered by MIT: the A-10 and F-15 are by Kaboldy, and the Su-25 is based on a drawing by Kaboldy, all CC BY-SA. The F/A-18 is by NASA. The Su-25 in the pictures of this page is our own model.
- **Models** in `own-models/`: the Su-25 is drawn from the plan by Kaboldy, CC BY-SA 3.0. The F/A-18A, F-35A and F-84F are drawn from public domain plans. Sources in [`own-models/README.md`](own-models/README.md).
- **Fonts:** SIL Open Font License or Apache 2.0, see `public/fonts/licenses/`.
- **React**, in the prototype: MIT, by Facebook, Inc. and its affiliates.

Not affiliated with Gaijin Entertainment. War Thunder is a trademark of its owner.
