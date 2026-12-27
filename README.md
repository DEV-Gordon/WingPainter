# WingPainter

<p align="center">
  <a href="README.md"><img src="docs/images/en-on.svg" alt="English" height="32"></a>
  <a href="README.es.md"><img src="docs/images/es.svg" alt="Español" height="32"></a>
</p>

[![CI](https://github.com/DEV-Gordon/WingPainter/actions/workflows/ci.yml/badge.svg)](https://github.com/DEV-Gordon/WingPainter/actions/workflows/ci.yml)

Paint aircraft skins for War Thunder in your browser, on the aircraft itself, and download a folder ready for `UserSkins`. Free, no account, no Photoshop.

> **[Open WingPainter](https://dev-gordon.github.io/WingPainter/)**. Version 0.1.1 is a beta: if something looks wrong, use **Report a problem** in the app, or [tell us](https://github.com/DEV-Gordon/WingPainter/issues).

[How it works](#how-it-works) · [What you can do](#what-you-can-do) · [What you need](#what-you-need) · [Questions](#questions) · [Roadmap](#roadmap) · [Try it](#try-it)

![The first screen: our own Su-25 in camouflage, the button that finds the game, and the list of aircraft](docs/images/choose-aircraft.png)

![Our models of the Su-25, F/A-18A, F-35A and F-84F, wearing test camouflage](docs/images/own-models.png)

*Our own models, drawn from published plans, with test camouflage.*

## How it works
1. **Find your War Thunder.** Choose the folder of your game. It is only read, and nothing leaves your computer.
2. **Choose an aircraft.** The list has 537 aircraft of rank V and up, and shows the shape of each one as soon as you choose it. Getting one ready to paint takes a few seconds, only the first time.
3. **Start with what you like**: a camouflage, a skin from your game or free paint. Add the rest when you need it.
4. **Name it and download.** You get a ZIP with one folder per variant.
5. **Unzip it** into `War Thunder/UserSkins`, refresh the list in Customization and pick your skin.

## What you can do
![The editor: layers on the left, the aircraft in the middle, the settings of the camouflage on the right](docs/images/editor.png)

![The five panels of the editor: camouflage, base, numbers, weathering and free painting](docs/images/panels.png)

| Layer | What it does |
|---|---|
| **Camouflage** | Twelve schemes, Eastern and Western, and twelve patterns: woodland, splinter, digital, tiger and more. Change the colours, the size and the variation, or press **Surprise me** |
| **Base** | The colour below everything, with the underside in its own colour and six kinds of edge |
| **Numbers** | Up to six characters in twelve fonts, on the nose, tail, wings or anywhere you click |
| **Images and text** | Your own pictures and lettering, which cross from one part of the aircraft to the next |
| **Weathering** | Soot, fading and dirt. Panel lines are optional and need a file that your own game writes |
| **Paint** | Brush, airbrush, line, eraser and fill, with eight tips and those you make from an image. Up to eight layers, and both sides at once if you like |
| **Shapes** | Wing tips, bands, stripes, leading edges and whole rudders with one click. Rectangles, circles and polygons, and signs with your own text |
| **Skin from your game** | A skin that is already in your `UserSkins`, below everything else. It is always right above the base |

A new skin has only its base, and you add the rest. Every layer can be hidden, moved, edited, shown alone or deleted at any time, and every change can be undone.

### To work faster
- **Start over a skin of your game.** The camouflage goes over it and lets it show. Click the aircraft where its underside begins, and the camouflage stops there.
- **Choose where**: wings, fuselage and tail, in any combination, for the camouflage and for Fill.
- **Compare**: hold <kbd>C</kbd> to see the skin without the layer in use.
- **Click a number, an image or a text** on the aircraft to go to its settings.
- **Double click a slider** to take it back to where it began, or write the exact value next to it.
- **Copy the colours** of a camouflage and paste them in another skin.
- **Take a skin to another aircraft.** Its numbers, images and shapes are placed again to fit.
- **Save a project file** to go on with a skin on another computer.
- **Save all my skins** in one file, from the first screen, and **Recover skins** if the browser loses them.

Press <kbd>?</kbd> in the editor for all the keys.

### See it and show it
**Look** changes how you see the aircraft, never the skin: daylight, sunset, night, or flat, with the exact colours of the file. It also marks where both sides share the same paint.

**Take a picture** gives a clean picture of the skin, with the background you choose or none, or a video of the aircraft turning.

![The download window: the name of the skin and the variants to include](docs/images/download.png)

The aircraft in the pictures is our own model. In the app you see the one of your game.

## What you need
- **War Thunder** installed on the same computer. The aircraft are read from it.
- **A recent browser with WebGL 2.** It is tested in Chromium, the base of Chrome and Edge, on a computer. Firefox and Safari should work, but nobody has tried them yet. They ask for the folder of the game each time you prepare a new aircraft.
- **A mouse is best.** Tablets work too, with fingers or a pen, but the game has to be on that same device or copied to it.

## Questions
The app answers more of them: [Questions](https://dev-gordon.github.io/WingPainter/#/questions).

**Can I be banned for using it?** WingPainter does not change the game. It makes a folder like the ones that anybody puts in `UserSkins`, the folder the game itself has for this. The rules of the game are Gaijin's, and what you paint has to follow them.

**Do other players see my skin?** No. A skin in `UserSkins` shows only on your computer.

**Why is my aircraft not there?** For now, only aircraft of rank V and up. See the [roadmap](#roadmap).

**Does it take skins from the game?** It only opens those that are already in your `UserSkins`. It never takes them out of the packs of the game. Do not use those of the market.

**Where are my skins kept?** In your browser. If you clear its data, they are gone: use **Save all my skins** now and then.

**Something looks wrong.** Use **Report a problem**, in the File menu: it writes the report, and you read it before you send it in GitHub. Add the aircraft, a screenshot of the game and, if you can, the project file.

## Why the paint has no cuts
The game's texture is a sheet with the parts of the aircraft scattered over it. Paint on that sheet and a stripe breaks at every joint.

WingPainter paints in space instead. A map says which 3D point of the aircraft each pixel of the sheet belongs to, and every colour is worked out from that point. A pattern or a stroke goes from the fuselage to the wing without a cut, and one design fits every variant of the same shape.

## Your files stay with you
There is no server. Your images, your projects and the files of your game never leave your browser. No accounts, no analytics, no trackers.

## Status
Everything above works. The checks run on every change: around 480 of the parts and 230 of the whole app in a browser.

Skins from the app have been flown in the game: camouflage, numbers and images, free painting, shapes, weathering, own brush tips, skins that start from another one, and textures of several sizes. Still to check: more kinds of aircraft, and a real tablet.

## Roadmap
What comes after the first release, in the order we have in mind. It has no dates, and it can change with what people ask for.

| | What | Why |
|---|---|---|
| **First** | Fix what the beta finds | It is what a beta is for |
| | Try Firefox, Safari and real tablets | Today only Chromium is tested |
| **Next** | Tint: a camouflage that keeps the details of the skin below | The panels and markings of a skin of the game would not be lost |
| | Turn a camouflage into paint, to retouch it with the brush | Today it changes only through its settings |
| | Masking tape, for clean edges with the airbrush | As on a real model |
| | Images that keep their own colours along a stroke | Today a brush tip has one color |
| **Later** | Aircraft of lower ranks | The way to read them is the same; each kind has to be checked |
| | Tanks | First, a short test: turrets, tracks and moving parts are another problem |
| | Gloss and metal | It depends on what the game accepts in a user skin |

Not planned: accounts, a gallery or anything that needs a server. Your files stay on your computer.

What is already built, step by step, is in [`specs/000-roadmap.md`](specs/000-roadmap.md).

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
- **Drawings** in `public/img/` and `reference/prototype/img/`, not covered by MIT: the A-10 and F-15 are by Kaboldy, and the Su-25 is based on a drawing by Kaboldy, all CC BY-SA. The F/A-18 is by NASA. The Su-25 in the pictures of this page, and in `public/img/card.png`, is our own model.
- **Models** in `own-models/`: the Su-25 is drawn from the plan by Kaboldy, CC BY-SA 3.0. The F/A-18A, F-35A and F-84F are drawn from public domain plans. Sources in [`own-models/README.md`](own-models/README.md).
- **Fonts:** SIL Open Font License or Apache 2.0, see `public/fonts/licenses/`.
- **React**, in the prototype: MIT, by Facebook, Inc. and its affiliates.

Not affiliated with Gaijin Entertainment. War Thunder is a trademark of its owner.
