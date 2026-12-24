# Decisions

What is settled, and why. To change one, ask Carlos first, then edit its row.

## Product
| # | Decision | Why |
|---|---|---|
| D01 | Free tool, static hosting, no backend and no accounts at launch | Simplest thing to run and to use |
| D02 | For now, only aircraft of rank VI and up | A first scope, chosen by Carlos. Lower ranks may come later |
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
| D17 | Position map: each texel of the game's sheet stores its 3D point, and whether it is body, wing or tail | Solves the seams between parts, with no formulas for each aircraft. Tested in the game |

## Aircraft
| # | Decision | Why |
|---|---|---|
| D18 | One platform per shape, several variants per platform. The variant is chosen when downloading | F/A-18A and C Late: 99.8 % same shape, 98 % same sheet. AV-8A and AV-8B, or two-seaters, are separate platforms |
| D19 | A variant can have several textures, and takes their names from the game's data | 8 aircraft use more than one; in 138 the name cannot be guessed from the file |
| D20 | The range of a map depends on the aircraft (10 to 45 m) | A fixed 10 m left out at least 18 models |
| D21 | Four states: to test, mapped, checked, in game. Only the last two show as Ready | An aircraft nobody looked at must not look finished |
| D22 | One aircraft per model is checked in the game, not all 405 | The rest share its map |
| D23 | The 3D view shows our own models, drawn from published plans. The game's model is only a guide, to lay the texture coordinates and to check | The shape on screen is ours |

## Repository
| # | Decision | Why |
|---|---|---|
| D24 | Everything in the repository is in English | Project rule |
| D25 | The repository is public. Game material never enters it | The code and the models are ours; the measurements belong to the game |
| D26 | MIT for the code. Each own model carries the licence its plan asks for | Respects the sources. See `own-models/README.md` |
| D27 | Carlos makes every commit and push, after reviewing the work | Nothing becomes public without his eyes on it |

## Still open
| # | Question |
|---|---|
| O1 | **Maps.** Position maps, covers and views are still measured on the game. Ask Gaijin for permission, or make them from our own models, before the site is public. Blocks spec 010, not the work before it |
| O2 | **Name.** WingPainter: no other app found with it; trademark and domain not checked |
| O3 | **Hosting of the maps.** The whole catalogue would take about 1.4 GB. Each visitor downloads only the aircraft they open |
| O4 | **Several textures** were tried only with a file altered for the test. Confirm with a real one, such as `a_4n` |
