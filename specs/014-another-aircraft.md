# 014 Use a skin on another aircraft

Accepted by Carlos on 2026-12-24. It comes after spec 013, so that shapes travel too.

One design for a whole squadron. The user takes the skin they have open to another aircraft and gets a copy that is already adapted. The original does not change.

## How it goes
1. **File → Use on another aircraft.** It opens the list of aircraft of the first screen, with its search and filters, and says which skin is being taken.
2. Choosing one reads it if it has to (spec 012) and opens the editor with the adapted copy, with the same name.
3. One line says what to look at, only if there is something: "Your freehand paint is hidden, because it was made for another shape." **Got it** closes it.

Leaving the list without choosing goes back to the skin as it was.

**Until spec 019**, when that aircraft already had a skin, there was one open skin for each (spec 006), so the app asks first: it names the skin that would be replaced, and offers **Replace it**, **Save it to a file first** and **Cancel**. Replacing is one step of undo, like Open project.

Aircraft that share a model do not need this: one skin already serves them all, in the download.

## What happens to each layer
| Layer | On the other aircraft |
|---|---|
| Base | Same colours. The edge of the underside keeps its settings, which are relative to the shape |
| Camouflage | Same pattern, colours, variation and size. The blotches fall in other places, because the shape is another |
| Numbers, images and text, in a zone | The same zone. Size and shift are kept in proportion to those of the zone |
| Numbers, images and text, placed freely | Next to the closest zone of the same direction, with the distance in proportion, and laid on the skin |
| Weathering | Same settings, worked out with the engines, guns and hinges of the new one |
| Shapes on the aircraft (013) | Worked out again with the new measures |
| Drawn shapes and signs (013) | Like the marks that were placed freely |
| Paint: fills | The same |
| Paint: strokes | Copied and hidden. They are paths in the space of the other aircraft and would not fit |

A paint layer with strokes and shapes becomes two, so that the shapes still show. If there is no room for one more layer, the whole layer is hidden and the line says so.

Order, opacity, names and hidden layers are kept. The panel line file is not taken: it belongs to one aircraft. The variants chosen for the download go back to those of the new one.

## What to look at
Said in the line, with the name of the place, and only when it happens:
- Paint that was hidden.
- A mark whose zone the new aircraft does not have, and where it went.
- A number that became less than half as large.
- A shape that the new aircraft cannot have, such as elevators on a delta wing. It is left out.
- A mark on a place that both sides share: the notice of the panel says it, as always.

## How it is made
- A function without a screen: project, platform it comes from, platform it goes to, and a way to find the skin at a point. It returns the new project and the list of what to look at. It never changes the project it gets.
- The project gets a new id and its own copies of the images, as when a project file is opened. The way from one editor to the next is the one of Open project.
- The format of the project does not change.

## Not here
Adapting strokes to another shape, taking a skin to many aircraft at once, and keeping copies linked, so that a change in one shows in the others.

## Acceptance
- **AC-014-1** From an open skin to the same design on another aircraft that was read before: three clicks, and under 3 s.
- **AC-014-2** The original skin is identical afterwards, and still opens.
- **AC-014-3** Base, camouflage and weathering keep every setting. Numbers and images in a zone are in that zone, in proportion.
- **AC-014-4** Every mark that is taken lies on the skin of the new aircraft: none floats or is out of sight. Tried between all the invented aircraft, and on the installed game with one of each category.
- **AC-014-5** Strokes are there and hidden, fills and shapes show, and the line says it.
- **AC-014-6** (gone with spec 019: the skin is one more) An aircraft that has a skin asks before replacing it. Undo brings it back, and Cancel changes nothing.
- **AC-014-7** To another aircraft and back: marks in zones end where they were, within 1 cm, unless one of the two did not have the zone.
- **AC-014-8** An aircraft that cannot be read leaves the skin as it was, with a message.
- **AC-014-9** With the keyboard only, and with a finger.
- **AC-014-10 (Carlos, in the game)** One skin with a number and an image, made on one aircraft and flown on two of different size.

## Decided when it was made (2026-12-25)
- What sits anywhere grows as much as the aircraft: by how far apart the places along the body are.
- If there is no skin where something should go, it moves towards its zone until it fits. In a zone, a mark only moves if it would float.
- A number or a mark smaller than 8 inches is not possible, so one that would be smaller stays at that size, also on the way back.
- The aircraft is read before the list is left. If it cannot be read, the list says why and the skin is still in hand.
- After **Save it to a file first**, the question stays: the file is in the downloads, and the user says when to replace.
- A model with several shapes shows them, and it takes one click more.
- On the installed game it was tried between the F/A-18A, the Su-25, the B-52H and the Mirage 2000C-S5, in both directions.
