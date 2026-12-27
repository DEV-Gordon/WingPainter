# Decisions

What is settled, and why. To change one, ask Carlos first, then edit its row.

## Product
| # | Decision | Why |
|---|---|---|
| D01 | Free tool, static hosting, no backend and no accounts at launch | Simplest thing to run and to use |
| D02 | For now, only aircraft of rank V and up | A first scope, chosen by Carlos. From VI to V on 2026-12-27, with spec 033. Lower ranks may come later |
| D03 | Made for the desktop, usable on tablets | It must not look like a tablet app on a PC |
| D04 | Dark by default, light available. Sober, military look | The first look was too cartoonish |
| D05 | Imperial units in the interface, metres inside | It is how War Thunder players measure |

## Painting
| # | Decision | Why |
|---|---|---|
| D06 | Schemes come in Eastern and Western sets; each platform opens on its own side | They hide aircraft in different ways |
| D07 | The underside colour and its edge belong to the Base layer | It must stay when the camouflage is hidden |
| D08 | Free painting is one more layer, created with + | Nobody loses the camouflage. A notice offers to hide it |
| D09 | Strokes are stored as paths in space, not as pixels | Sharp at any resolution, small files, undo by stroke, works on every variant |
| D10 | Intakes, nozzles, sensors and stowed parts are never painted | The camouflage ran into the engine |

## Download
| # | Decision | Why |
|---|---|---|
| D11 | One folder per variant, with only its `.blk` and one `.tga` per texture | Tested in the game: without `_n`, the game uses its own relief |
| D12 | The `_n` file is optional and only the user can bring it | It marks panel lines and rivets. It belongs to the game |
| D13 | The user names every skin, and the folder uses that name | Carlos rejected generic names |

## Engine
| # | Decision | Why |
|---|---|---|
| D14 | Angular and TypeScript, signals, no SSR | Carlos works in Angular; the editor is one long-lived screen |
| D15 | The engine is a separate package without a framework | Tested alone, reused in a worker, survives a change of framework |
| D16 | The CPU engine in a worker is the only painter; the graphics card only displays | Fast enough in the prototype, and one implementation can be checked against golden results. Two would drift apart |
| D17 | Position map: each texel of the game's sheet stores its 3D point, and whether it is body, wing or tail. It is made on the user's computer, from their own game | Solves the seams between parts, with no formulas for each aircraft. Tested in the game. The site gives away nothing of the game |

## Aircraft
| # | Decision | Why |
|---|---|---|
| D18 | Aircraft that share a model share a map. Aircraft with different models each get their own, even when they look alike | Reading one takes seconds, so nobody has to borrow the map of a sister aircraft |
| D19 | A variant can have several textures, and takes their names from the game's data | 8 aircraft use more than one; in 138 the name cannot be guessed from the file |
| D20 | The range of a map depends on the aircraft (10 to 45 m) | A fixed 10 m left out at least 18 models |
| D21 | An aircraft opens without a notice when everything about it was named by the model or measured. If something was assumed, the app says what to look at | Nobody can look at 405 aircraft first. The app has to know when to doubt. See `measuring.md` |
| D22 | Before the release, one aircraft of each kind is checked in the game: one and two engines, delta wing, side intakes, two textures | The rest follow the same rules |
| D23 | The 3D view shows the shape in the user's game. Our own models stay for the pictures of the site | People paint on the real shape |
| D28 | The user points to the folder of their game and the app reads the aircraft from it, in the browser. The folder is only read | More work once, but every aircraft is there and the shape is exact. There are no maps to publish or to host |
| D29 | A skin the user already has in `UserSkins` can be the start of another one. The app never takes skins out of the packs of the game, and says that those of the market are not to be used | The wand of the game writes that file for people who make skins. The app cannot tell where a file comes from, so it is a notice and not a lock |

## Repository
| # | Decision | Why |
|---|---|---|
| D24 | Code, comments, commits and docs are in English. The interface is in English, and also in Spanish from spec 022. The README is in both | Project rule. Spanish accepted by Carlos on 2026-12-25 |
| D25 | The repository is public. Game material never enters it | The code and the models are ours; the measurements belong to the game |
| D26 | MIT for our source files. `packages/game-files` is GPL-3, because it uses the decoder of WT Skin Studio, and so is the app as it is published. Each own model carries the licence its plan asks for | There is no official decoder that can be given away, and writing one is long and uncertain. Accepted by Carlos on 2026-12-24 |
| D27 | Carlos makes every commit and push, after reviewing the work | Nothing becomes public without his eyes on it |

## Still open
| # | Question |
|---|---|
| O2 | **Name.** WingPainter: no other app found with it; trademark and domain not checked |
| O4 | **Several textures** were tried only with a file altered for the test. Confirm with a real one, such as `a_4n` |
