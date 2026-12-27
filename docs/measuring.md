# Measuring an aircraft

How the app gets, from the model in the user's game, everything the editor needs: what is skin, where the engines, intakes and guns are, and where marks and dirt go. It runs in a worker, for spec 012. The result is the same `platform.json` and position maps the editor already reads.

**The idea: ask the model first, measure second, guess last.** The game names its parts, because it needs to know where to draw a flame or a flash. Where a name says it, the app does not guess from the shape.

Tried on 2026-12-24 with the 356 models that the 405 aircraft of the catalogue share. All were read without an error; each took 3.4 s in the middle case and 8.3 s in the worst (a B-52H), in Node, on one thread, without the last step (the maps). On 2026-12-27 rank V joined them: 463 models for 537 aircraft. The table counts the first 356.

## What the model says
| Sign in the model | What it gives | Models that have it |
|---|---|---|
| Part `jet_flame…` | Axis of each engine | 355 of 356. The Tu-95M has propellers |
| Part `flare…` with the material of a weapon's fire | Muzzle of each gun | 356, counting those of gun pods |
| Part `prop01…` on a jet | Fan of the engine: the bottom of an intake | Some |
| Part `prop01…` whose blades reach more than 1 m from their axis | A propeller. Drawn dark, never painted | Tu-95M, Tu-4, Washington B.1 and A2D |
| Name that ends in `_dmg` | What takes the place of a part once it is hit. Left out | The propellers |
| Parts `wing`, `flap`, `slat`, `aileron`, `elevon`, `rudder`, `elevator`, `stab` | Areas, hinges and edges | Wing and rudder, 356. Slats, 207 |
| Parts `gear`, `wheel` | Wheels, for mud | 356 |
| Material of glass | Canopy and sensors | 356 |
| Texture of each material | Which parts wear the skin | 356 |

## Steps
### 1. Sort the triangles
| Group | Rule | Used for |
|---|---|---|
| Skin | Its texture is one of the aircraft's body | Everything |
| Glass, cockpit, other solid | The rest of the materials that are not effects | Hide what is behind. Drawn dark |
| Effects | Fire, null, propeller discs | Only their position. Never drawn, never hide anything |
| Loads | Pylons, pods, tanks, launchers, bombs, seats, parachutes. Also what wears another texture and is not a part any aircraft has, and the glass of a sight whose housing does not wear the skin | Left out |

**The body's textures.** The one of the catalogue is not always the one the model carries: 15 models wear another aircraft's, which the game swaps. So:
1. The map comes from the texture with the largest area.
2. Any other texture with over 15 % of that area is one more sheet, unless its name says inside, interior, cockpit, bay, pylon, pod, nozzle or a load. About 18 models have one, such as the F-111, the B-66 and the Javelin, and the catalogue does not list most of them.
3. The name written in the `.blk` is the catalogue's when it has one. Otherwise, the model's.

**Shared places.** Two faces can use the same place of the sheet. What can be seen wins over what is hidden, the skin over wheels and loads, and what gets painted over what is dark: the inside of an F-15's intake shares its sheet with the outside. A small lens or badge that wears a big piece of the sheet is left out of the map.

The model has no normals that can be used, so they are computed: smooth, with a crease at 45°. Which way is out is decided by the test of step 2: outside sees more sky.

### 2. How much sky each point sees
Everything about openings depends on this. It is the slow part, so it does not run on every texel:
- Points on the skin, about one every 6 cm: 160,000 at most.
- 64 directions. For each one, the aircraft is drawn as a depth image of 900 × 900, with the **second level of detail** of the model, which has about half the triangles.
- Each point gets: how much sky it sees, and how much of that is ahead, behind, above and below.
- Each texel then takes the values of the nearest point that faces the same way.

### 3. Nozzles
For each `jet_flame`:
1. Take its height and its side. Its own direction is ignored: one model has it backwards. The axis always runs aft.
2. Cut the solid parts every 2 cm along the axis, from 30 cm ahead of the flame. In each cut, look in 24 directions for the nearest wall, up to 1.1 m.
3. It is a ring when 20 of the 24 find a wall and the distances are alike.
4. The **last ring** is the lip. Its middle distance plus 6 cm is the radius of the soot.
5. Two engines that should be alike are made alike: same height, same distance to the middle, same station.

When there is no ring:
- If another engine has one, this flame is a rocket for take-off (A-4, Mirage III). It is dropped.
- If none has one, the outlet is not round or is on the side (F-117, Harrier). The start of the flame is the nozzle, and its half-width is the radius.
- Many flames in rows (B-66) are rockets: only those within 30 cm of the axis of a tail pipe count. If none does, the pipe itself is the nozzle.

Parts called `nozzle…` are metal only within 2.5 m of an engine's outlet: the F-15 calls the ramps of its intakes that.

The inside of the pipe is never painted: skin that sees almost no sky, or only sky behind, connected to the lip.

### 4. Intakes
1. Candidates: points that see less than 30 % of the sky, with three quarters of what they see **ahead**.
2. Join the ones closer than 20 cm. Keep groups at least 28 cm wide, so that vents and gaps are not intakes.
3. Follow the wall inward while it goes on and sees no sky, as far as the fan if there is one, and the wing's root at most.
4. Pairs: what is found on one side is looked for on the other with looser limits. Both sides end up alike.
5. Drop groups that lie behind a nozzle's lip or inside a nozzle.

They are drawn dark and never painted (D10). The lip stays painted.

Seven models gave no intake: the five Saab 37, the Javelin and the F-16I. The last two were measured on the wrong texture, which step 1 now solves. For the Saab the limits are tried again at 60 % ahead. If there is still none, the inside gets painted and a notice says so.

### 5. Guns
1. The muzzle is the front of the gun, where the flash begins: its rearmost point, at the middle of its height and width.
2. It belongs to the aircraft if there is skin within 30 cm. Farther away it is a pod's, and is ignored.
3. Without a flash, the front of a part called `gun…`, such as on the F-15E.
4. Without either, there is no gun and no soot. It is right for a Phantom of the Navy or a MiG-25. **It is not a warning.**

`gun` is a list, because an F-84F has six. The old form, with one muzzle, is still read.

### 6. Parts that are not painted
Sensors (`optic…`), the parts of a gun, wheels, the inside of wells, and small parts that are mostly hidden when stowed. A part that is only partly hidden keeps its paint.

### 7. Areas
- **Wings**: parts with a wing's name.
- **Tail**: elevators and stabilisers, plus the fin: thin, upright skin that touches the rudder. Models of delta wing without elevators have only the fin.
- **Fuselage**: the rest. A door takes the area of the skin around it.

### 8. Places for marks
Six places, as today: nose, intake, rear fuselage, tail, wing tops, under wings.
- **On the sides**: the centre of the largest clear circle of flat skin, seen from the side, between two stations. The stations come from the canopy, the lip of the intake and the length.
- **Tail**: 55 % of the height of the fin, at the middle of its width.
- **Wings**: 52 % of the span, at the middle of the chord.
- **Mirror check**: if left and right share the sheet there, a number would read backwards on one side. The place is not moved: the platform keeps the list in `shared`, a new number starts on a place that is not in it, and the editor says so when a mark is put on one that is.

### 9. Edge of the underside and wear
| Data | From |
|---|---|
| Edge of the underside colour | The sharp line of the body if it has one, as on the F-35A. If not, 27 % of its height |
| Hinges and slats | The front of the flaps and the rear of the slats, along the span. If there are none, 25 % and 15 % of the chord |
| Soot | The rings of step 3 and the muzzles of step 5 |
| Oil and keel | The belly, ahead of the nozzle and behind the nose wheel |
| Mud | The wheels |
| Boot marks | The wing's root beside the canopy |

### 10. Maps and viewer
- Which control surface each texel is, by the names of the parts, in the three lowest bits of the green channel of the low tile: 1 rudder, 2 elevators, 3 ailerons, 4 flaps, 0 none. A `flaperon` or an `elevon` is an aileron, a spoiler (`aileron_interceptor`) is nothing, and a `stab` is an elevator only when there is no part with that name.
- The map of each texture at 2048, with what is visible drawn over what is hidden, and a margin of 4 texels. The 1024 one, which the editor paints live, is every second texel.
- For a texture of 4096 or more in the game, a second map with the first download: the same drawing at 4096, in strips of 512 rows, each with one row more above and below. Its first two tiles hold the high and the low byte of each coordinate, 16 bits instead of 12. The third has shade, normals, and in one byte the area (2 bits), the control surface (3), seen from below, no skin near, and not painted. What is more than 64 rows away from any skin is black. `drawStrips` makes it and `decodeStrip` reads it.
- How large a texture is comes from the start of the packs `content.hq/hq_tex/res/hq_tex_aircrafts/*.dxp.bin`: names and sizes. The pictures behind it are not read.
- The mesh of the viewer: visible skin, glass and dark parts, with the same coordinates as the map.
- The cover is a picture of that viewer. The four flat views of the prototype are not needed.

## How sure it is
Each measure keeps how it was found: **named** by the model, **measured** on the shape, or **assumed**. Nobody will look at 405 aircraft before the release, so the app has to know when to doubt.
- All named or measured: the aircraft opens with no notice.
- Something assumed: it opens the same, with one line that says what to look at, such as "The intake could not be found. Check it before you download."

An aircraft is never refused because of a measure.

## Corrections
If the rules fail on an aircraft, the repair is data: `data/corrections.json`, by model. It says **which** part or rule to use ("the nozzle is the start of the flame", "this texture is a second sheet"), **never coordinates**, because nothing measured on the game enters the repository. A correction that serves three aircraft becomes a rule.

## Checked against the four aircraft measured before
| | Difference |
|---|---|
| Station of the nozzle | Up to 13 cm (F-84F); 3 cm or less in the other three |
| Height and side of the nozzle | Up to 6 cm. The name is better: it gives the axis, and the old measure gave the middle of the lip |
| Muzzle | Up to 45 cm along the barrel, 4 cm across |
| Intakes | Same ones, no false ones ahead of the nozzle |
| New | The guns of the Su-25 and the F-84F, which had to be filled in by hand |

## Tests
Invented models, made in the test, each with one difficulty: a round nozzle, a flat one, a rocket beside an engine, a gun and a pod, two textures, an intake with a fan, a vent that is not an intake, a tail without elevators. The real ones run only where the game is installed: all 356 are read, and the four known ones are compared with their maps.
