# 016 The texture size of each aircraft

Asked for by Carlos on 2026-12-24.

Every skin is downloaded at 2048 × 2048. More than a quarter of the aircraft wear a larger sheet in the game, so their skins come out softer than they could. The size has to be the one of each aircraft, without a setting to choose.

## Measured before writing this (2026-12-24, on one installation)
The main sheet of the 405 aircraft of the catalogue:

| Size in the game | Aircraft |
|---|---|
| 1024 | 3 |
| 2048 | 285 |
| 4096 | 111. F-35A and F/A-18 among them |
| 8192 | 2: B-52H and Tu-95M |
| Not found | 4, whose texture has another name |

The size is in the header of the packs of textures, `*.dxp.bin`. The large ones are in `content.hq`, and their names end in `$hq*`. The Su-25, F/A-18A, F/A-18C Late and F-35A have the size of the files that the game writes in their templates.

One map, in Node, for the F-35A:

| | 2048 | 4096 | 8192 |
|---|---|---|---|
| Measuring the aircraft | 4.7 s | 6.8 s | 14.6 s |
| Map as a picture | 7 MB | 22 MB | 54 MB |
| Map open in the engine | 168 MB | 671 MB | 2.7 GB |
| One texel on the aircraft | 9 mm | 5 mm | 2 mm |

Two things follow. A whole map of 4096 does not fit in the memory budget (700 MB), so it has to go in pieces. And the map rounds positions to 5 mm for an aircraft of 10 m, and more for larger ones: that is one texel at 4096, so edges would show steps.

## The rule
| In the game | Download |
|---|---|
| Up to 2048, or not known | 2048, as today |
| 4096 | 4096 |
| 8192 | 4096. A file of 8192 takes 268 MB and its map does not fit |

- Each texture of an aircraft has its own size.
- The download dialog says it: "4096 × 4096, the size of this aircraft in the game". There is nothing to choose.
- The editor keeps painting at 1024 at once and at 2048 when the user stops. The larger size is only for the download.

## How it is made
- **Reading.** `packages/game-files` reads the header of the packs of textures: names and sizes, never a picture. Only the packs of aircraft in `content.hq` are opened, when the folder is chosen. If they are not there, the size is 2048.
- **Measuring.** The size becomes a setting of the last step, which draws the sheet. What is found on the aircraft does not change.
- **Map.** A second format for the large size: 16 bits for each number of the position instead of 12, in horizontal strips that are opened one at a time. The one of 2048 stays the same.
- **When.** The large map is made with the first download of an aircraft that needs it, with its progress, and kept with the rest. Opening an aircraft is as fast as today.
- **Download.** The engine paints strip by strip into the `.tga`. A design is made of points in space, so nothing else changes, and projects open the same.
- **Panel lines** already accept a file of 4096.

## What it changes
| Where | Change |
|---|---|
| Spec 001, AC-001-3 | The `.tga` has the size of its texture |
| Spec 004 | "One variant in under 5 s" is for 2048 |
| Spec 012 | The app also reads `content.hq`, only the headers |
| Spec 015 | Nothing: pictures use the 2048 of the editor |

## Acceptance
- **AC-016-1** On invented packs, the size of each texture is read without reading its picture. A damaged pack costs only what it holds.
- **AC-016-2** On the installed game, at least 400 of the 405 aircraft give a size, and the four templates have the size that is read.
- **AC-016-3** The `.tga` of an aircraft of 4096 is 4096 × 4096, and the one of 2048 is byte for byte the one of today.
- **AC-016-4** At 4096, no edge has steps larger than one texel, on aircraft of 10 m and of 30 m.
- **AC-016-5** Halved, the sheet of 4096 looks like the one of 2048: at most 2 % of the texels differ visibly, all of them on edges.
- **AC-016-6** The first download at 4096 takes under 25 s and the next ones under 15 s, with progress, and the page keeps answering. Cancelling leaves everything as it was.
- **AC-016-7** Memory stays under 700 MB while downloading at 4096.
- **AC-016-8** Eight F-35A in one ZIP are painted once.
- **AC-016-9** Without `content.hq`, and with aircraft kept from before, the download is 2048 and works.
- **AC-016-10 (Carlos, in the game)** The same skin on the F-35A at 2048 and at 4096, seen up close: the second one is sharper and nothing is out of place.

## Measured when it was done (2026-12-25)
With the F-35A of an installed game, in Chromium:

| | Time | Memory in use, at most |
|---|---|---|
| First download | 13.5 s | 673 MB |
| The next ones | 5.5 s | 450 MB |
| The eight F-35A at once | 10 s | 546 MB |

- 400 of the 405 aircraft give a size. Without one: Mirage 2000D-RMV, J35J, J35XS, Su-15TM and Harrier FRS.1 (early), which are downloaded at 2048.
- Halved, the sheet of 4096 with the skin that each aircraft opens with differs from the one of 2048 in 0.3 % to 1.8 % of the texels with skin (F-35A, F/A-18A, Su-27, B-52H). With small patches of strong colours it is up to 3.2 %: what differs are edges, and that design has many.
- The large map is made in a worker of its own, which is closed when it ends. If the folder of the game is not open and the map was not made before, the download is 2048 and the dialog says how to get 4096.
