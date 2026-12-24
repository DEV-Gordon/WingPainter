# 011 Adding aircraft

**Replaced by spec 012.** With the aircraft read from the user's game, adding one is a row in `data/catalog.json` and, if the rules fail on it, a line in `data/corrections.json`. What follows describes the folders of data, which the tests and the prototype still use.

A new aircraft is a new folder of data in `public/platforms/`, without touching code. Can be used from the first day with the prototype; the new app joins after spec 004. Carlos checks one aircraft per model in the game: the skin from the side and from below.

## States
| State | Meaning | In the app |
|---|---|---|
| (none) | No file yet | Planned |
| to test | Uses the map of a sister aircraft | To test |
| mapped | Measured, nobody looked | To test |
| checked | Its maps were reviewed | Ready |
| in game | Carlos saw it in the game | Ready |

## In the app
- The list of platforms is read when the app starts. A new folder in `public/platforms/` appears without building again.
- A `platform.json` that does not follow the schema is skipped, with its name in the console. The others still load.
- A platform without `cover.webp` shows its 3D view instead.

## Acceptance
- **AC-011-1** Copying a platform into `public/platforms/` and its id into `index.json` makes it appear and work, with no change of code.
- **AC-011-2** A broken `platform.json` does not stop the rest.
- **AC-011-3** Every `platform.json` in the folder follows `schemas/platform.schema.json`.
- **AC-011-4** Counts of ready and to test match the states.
- **AC-011-5 (Carlos, in the game)** The first batch of five to ten aircraft, one skin each.
