# 012 Aircraft from the user's own game

Accepted by Carlos on 2026-12-24.

The site stops needing maps of its own. The user points to the folder of their game, and the app reads the aircraft from there, in their browser. They paint on the real shape, every aircraft of rank VI and up is available, and nothing of the game is ever on the site.

## The first screen
1. The page opens as today: what the app does, and the whole catalogue to look through. Nothing is asked before the user wants to paint.
2. One main button: **Find my War Thunder**. It says that the folder is only read, and that nothing leaves the computer. It shows the usual path: `Steam / steamapps / common / War Thunder`.
3. The list then shows the aircraft that are in that installation. **Only rank VI and up** (D02).
   On a phone or a tablet, where the game cannot be, the screen says to open the page on the computer where it is.
4. Choosing one reads it, with its progress, and opens the editor. From there everything is as it is now: layers, projects, download.

An aircraft that was opened once opens again **without the folder**: its data stays in the browser. The first screen says how much room they take, and deletes them if asked: the skins stay. When the game updates, choosing the folder again renews it.

## Choosing the folder
- With `showDirectoryPicker` where it exists. The folder is remembered, and the next visit only asks for permission again.
- Chrome refuses folders inside `Program Files`, where Steam installs by default. There, and in Firefox and Safari, a plain file chooser for folders does the job. It cannot be remembered.
- The folder above, or one inside the game, is understood too, or the message says which one to choose.
- The app never writes in the game's folder. The skin is still a ZIP.

## Reading an aircraft
A new package, `packages/game-files`: pure TypeScript, no DOM, in a worker. Bytes in, geometry out.
1. Finds the model in the `.grp` files. The catalogue says the name of the model of each aircraft. Since spec 016 it also reads the headers of `content.hq`, for the size of the textures.
2. Decompresses it, and reads its parts, texture coordinates, materials and skeleton.
3. Makes what `public/platforms/` holds today: position maps, areas, places for marks, nozzles, gun, wear and the mesh of the viewer. The format of the platform does not change, so neither do the engine, the editor and the projects.

How each thing is found is in [`docs/measuring.md`](../docs/measuring.md).

Each aircraft gets its own map, so nobody borrows the one of a sister aircraft. If the user has `UserSkins/template_<file>`, its `_n.tga` is offered for the panel lines without looking for it.

A game file is not trusted: sizes are limited, and what cannot be read gives a message with the name of the aircraft and leaves the rest working.

## Measured before writing this (2026-12-24, on one installation)
| What | Result |
|---|---|
| Aircraft of the catalogue found in the game | 405 of 405 |
| Listing the aircraft | 2.5 s. Only the start of the files of aircraft has to be read |
| Reading the model | 356 of 356, without an error. The 405 aircraft share them |
| Compression | Oodle |
| Decompressing and reading one | Half a second, 1.7 s at most |
| Finding nozzles, intakes and guns too | 3.4 s in all, 8.3 s at most (B-52H), in Node |
| Su-25, F/A-18A, F-35A and F-84F against the maps of today | Same place on the sheet: middle difference of 6 to 8 mm, about the rounding of the map. Parts that hide each other were not told apart yet |

## Measured once built (2026-12-24, same installation)
| What | Result |
|---|---|
| Models measured, with their maps | 356 of 356, without an error. Only the Tu-95M has no nozzle, as it should |
| Visible skin within 2 cm of the maps of before | Su-25 99.8 %, F/A-18A 99.5 %, F-35A 99.5 %, F-84F 99.8 %. Same area in 99.9 % or more |
| Listing the aircraft, in the browser | 0.2 s, from a local copy with only the files of aircraft |
| First reading, in the browser | Su-25 5 s, F-15E 5.4 s, B-52H 6.5 s, F-111F 6.9 s |
| Opening it again, from the list to the painted aircraft | F-15E 1.2 s, B-52H 1.3 s, with the 3D drawn by the processor instead of a graphics card |

Not measured: folders on a slow disk, and Firefox and Safari.

## Settled
- **The decompressor** is the one of WT Skin Studio, in plain JavaScript and GPL-3. It goes in `packages/game-files`, with its notice and its licence. The published app is GPL-3 as a whole; our other source files stay MIT.
- **The rules of the game.** The licence of the game forbids taking it apart. The site gives away nothing of the game, which lowers the risk and does not remove it.

## What it changes
| Where | Change |
|---|---|
| D17, D18, D21, D22, D28 | The map is made on the user's computer, one for each model |
| D23 | The viewer shows the shape in the user's game. Our own models stay for the pictures of the site and for trying the app without the game |
| D26 | The licence, as said above |
| O1, O3 | Closed: there are no maps to publish or to host |
| `legal.md` | "The site must not ask for game archives" becomes "must not contain, download or send them" |
| Constitution, 1 | The two minutes start once the folder is chosen |
| Spec 010 | No permission to wait for. The site can be published from the repository |
| Spec 011 | Adding an aircraft is a row in the catalogue |

## Order of work
1. Decisions and documents of the table above. **Done.**
2. `packages/game-files`: archive, decompressor, model. Tests with invented files; the real ones only where the game is installed. **Done.**
3. The measures of `docs/measuring.md` and the maps, compared with the four of today. **Done.**
4. The folder, the list and what is kept in the browser. **Done.**
5. Publishing.

## Acceptance
- **AC-012-1** From the first screen to a painted aircraft: choose the folder, choose the aircraft. Nothing else is asked.
- **AC-012-2** The list has only aircraft of rank VI and up that are in that installation.
- **AC-012-3** Reading an aircraft takes under 10 s the first time and 2 s after that, and does not freeze the page.
- **AC-012-4** The maps of the Su-25, F/A-18A, F-35A and F-84F match those of today: 99 % of the visible skin within 2 cm, and the same areas.
- **AC-012-5** All 405 aircraft are read without failing, in a test that runs only where the game is installed.
- **AC-012-6** A folder that is not the game, one inside it, one in `Program Files` and a damaged file each say what to do.
- **AC-012-7** An aircraft that was opened before opens without the folder. Projects made until today open the same.
- **AC-012-8** The app never writes in the folder, and no request carries anything from it.
- **AC-012-9** The published site and the repository hold nothing of the game.
- **AC-012-10 (Carlos, in the game)** One skin on an aircraft we never had, seen from the side and from below.
- **AC-012-11** Nozzles, intakes and guns are found on the invented models of `docs/measuring.md`, one test for each difficulty.
- **AC-012-12** On the installed game, every model gives at least one nozzle, except those with propellers, and none is more than 15 cm from the four measured before.
- **AC-012-13** When something was assumed, the editor says what, in one line, and still opens.
