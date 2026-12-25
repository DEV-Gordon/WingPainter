# 019 A new first screen

Accepted by Carlos on 2026-12-25.

The first screen was made when the site had four aircraft of its own. Now they come from the user's game, all of them can be painted, and people make more than one skin. This spec puts the screen up to date: the skins the user has made, a list of exact aircraft, and the shape of each one as soon as it is chosen.

## Two lists
On the right, two tabs: **My skins** and **Aircraft**. With no skin yet there are no tabs, only the aircraft. With one or more, the screen opens on My skins, and **New skin** goes to the aircraft.

### My skins
- One card for each skin, the newest first: its picture, its name, its aircraft and when it was changed.
- A click selects it and shows it large on the left. **Continue** opens it, and so does a double click.
- **Rename**, **Duplicate**, **Save project file** and **Delete**, in a menu of the card. Delete asks first, as today.
- The search looks at the name of the skin and of the aircraft.
- A skin of an aircraft that is not in this browser nor in the game is listed too, and says which folder it needs.

### Aircraft
- **One row for each exact aircraft**, with its name, country and rank. No families to open and nothing to choose twice.
- Above the list, **Recent**: the last five aircraft that were painted.
- The search, the category, the country and the rank stay. The order is by name or by rank. "Ready", "to test" and "Most aircraft" go away: with the game there, everything can be painted.
- Two that share a name say what tells them apart, as today: the operator, or else the country.
- Without the folder of the game, the list shows and the main button is **Find my War Thunder**.
- **Start painting** always makes a new skin. If the aircraft has some, the row says how many, and that text goes to them.

Aircraft with the same shape, such as the F-35A of eight countries, share their skins. The one that was clicked is the variant that the download offers first.

## Several skins for each aircraft
- **New skin**, in the File menu, makes another one. The one that was open stays in My skins. Today it takes its place.
- **Open project file** adds a skin and does not replace any.
- **Use on another aircraft** (spec 014) adds a skin there. Its question about replacing goes away, and with it AC-014-6.
- A new skin that nobody changed is not kept.
- The address of the editor says which skin it is, so a reload opens the same one. An old address opens the newest skin of that aircraft.

The skins that are already in the browser stay as they are.

## The shape, when it is chosen
Today it only shows if the aircraft was opened before; if not, there is a text. Now it is read from the game when the row is chosen, unpainted and turning, while the user decides.

- Reading only the shape takes a tenth of the time of getting an aircraft ready to paint, which is 3 to 7 s.
- It is the shape that the game shows from some distance, in one grey, without what the editor works out: what cannot be seen from outside and the holes of the engines.
- It is not kept. If another row is chosen meanwhile, it is dropped.
- With the skins of My skins, the large view shows the aircraft **with its paint**, if it is in this browser.
- An aircraft that was opened before shows as today.

## The picture of each skin
When a skin is saved and the user leaves it or stops for a while, the editor takes a small picture from three quarters, 320 × 180, and keeps it with the skin. It never leaves the browser, it is not in project files, and it is deleted with the skin. A skin of before has none until it is opened: it shows its camouflage instead.

It is not the picture to show to others: that is spec 015, which can use the same function of the viewer.

## What it changes
| Where | Change |
|---|---|
| Spec 002 | Its list of platforms, states and order |
| Spec 006 | "One open skin per platform for now" |
| Spec 014 | Replacing the skin of the other aircraft |
| `packages/game-files` | A function that gives only the shape |
| Storage | The picture of each skin. The project format stays |

## Not here
Folders or labels for the skins, a picture of every aircraft in the list, sharing, and automatic names (spec 020).

## Order of work
1. Several skins for each aircraft, in the store and in the editor.
2. The shape on its own, and the large view.
3. The list of exact aircraft.
4. My skins, with its pictures.

## Acceptance
- **AC-019-1** On a first visit with the game found, from the list to painting: two clicks. Back to the last skin on another visit: one click after the page opens, or two if the browser has to ask for the folder.
- **AC-019-2** Two skins of the same aircraft are both kept, each with its own changes. New skin, Open project file and Use on another aircraft never replace one.
- **AC-019-3** Skins kept before this spec show and open the same.
- **AC-019-4** Rename, duplicate and delete change only that skin. A duplicate keeps its images and the skin it starts from after the first one is deleted.
- **AC-019-5** The list has each aircraft of the game once, 405 with the whole catalogue, and the filters and the search match the catalogue.
- **AC-019-6** The shape of an aircraft that was never opened is read in under 1 s, on the installed game, with one of each category. Choosing ten rows in a row leaves only the last.
- **AC-019-7** An aircraft that cannot be read says so in its place, and the list still works.
- **AC-019-8** The picture of a skin shows its last paint after leaving the editor, and goes away with the skin.
- **AC-019-9** The list answers in under 100 ms while searching, with 405 aircraft and 100 skins.
- **AC-019-10** With the keyboard only, with a finger, and at the smallest width that the screen allows today.
- **AC-019-11** A reload in the editor opens the same skin. An old address opens the newest one of the aircraft.
- **AC-019-12 (Carlos)** Three skins for one aircraft, downloaded and seen in the game, each with its own paint.

## Notes
- In the browser, with the installed game, the AV-8B took 0.6 s from the click to the screen, the F-16C 0.4 s, the B-52H 0.6 s and the MiG-21bis 0.3 s.
- The picture of a skin is taken when it has been still for 2.5 s and when the editor is left. If the browser is closed before, it shows how it was the last time.
- Where the browser cannot save, New skin and Open project take the place of the skin that was open, and Undo brings it back.
