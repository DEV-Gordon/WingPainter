# 021 Own brushes

Written on 2026-12-25 from a note that Carlos approved that day. He asked for it to be done without waiting for him, so its details are open to change.

The Brush has eight tips. Now the user can add theirs from an image: a stencil, a row of rivets, a stain, a leaf.

## Adding one
At the end of the tips, **Add tip** opens a file: PNG, JPG, WebP or any image that the browser reads. The new tip is chosen at once.

- **The image is a shape, not a picture.** It paints with the color that is chosen, like every tip. To put an image with its own colors there is the Images layer.
- **What paints:** in an image with transparent parts, what is not transparent. In one without them, what stands out from its border: a black drawing on white and a white one on black both work.
- The empty border is cut away, so the size of the brush is the size of the drawing.
- An image of a single tone would leave nothing: it says so and is not added.

## Painting with one
Brush, Line and Eraser use it. The drawing is laid on the skin again and again along the stroke. Below the size there are two settings, only for these tips:

- **Spacing**, from 5 to 200 % of its size. Low makes a solid line; 100 % puts them side by side, as rivets need.
- **Turn:** *With the stroke*, *Always upright* or *At random*.

One click leaves one. With both sides at once, the other side is like a mirror, except upright ones, which read well on both.

Everything else is as with the other tips: strength, pen pressure, undo, one stroke never darkens itself, and it goes from the fuselage to the wing. A drawing that lands on an edge bends over it as far as its size.

## Where they are kept
- **In the browser**, for every skin. **Delete tip** forgets one. The strokes painted with it stay as they are.
- **In the project**, those that it uses. Whoever opens the file sees the skin as it is and can go on with the same tips. They also see them among theirs while that skin is open.
- An own tip is 128 × 128 levels of coverage, about 20 KB. A project holds up to 32 of them.

## Format
The project is version 4. It adds `brushes`, with the drawing of each tip, and `own` in the strokes that use one. Versions 1 to 3 open as before. An older copy of the app does not open version 4, and says that it is newer.

## Acceptance
- **AC-021-1** From an image to a stroke with it in three steps: Add tip, choose the file, paint.
- **AC-021-2** An image with transparency, a dark one on light and a light one on dark give the same tip. One of a single tone, or a file that is not an image, says what happened and adds nothing.
- **AC-021-3** Spacing and turn do what they say: the number of drawings on a line, their direction, and the same on both sides.
- **AC-021-4** What shows while painting is what stays, and what is downloaded at each size.
- **AC-021-5** Projects of versions 1, 2 and 3 open and paint the same as before.
- **AC-021-6** A project with own tips travels in its file to a browser without them and paints the same. A file with a damaged tip does not open, and says so.
- **AC-021-7** The tips are there after a reload and in another skin. Deleting one changes no skin.
- **AC-021-8** The first piece of a stroke shows in under 100 ms, and the page never stops for more than 50 ms while painting with one.
- **AC-021-9 (Carlos)** A skin with an own tip in the game.

## Not now
Images with their own colors along a stroke, tips that change size at random, and sharing packs of tips.
