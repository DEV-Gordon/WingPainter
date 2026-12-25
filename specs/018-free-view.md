# 018 Free view

Accepted by Carlos on 2026-12-25.

Turn and move the aircraft any way in 3D, also while painting.

## What stops it today
- The aircraft turns around itself and tilts, but it never rolls and never goes upside down (spec 002). The belly can only be seen from low down, with the nose always level.
- With a brush, the right button turns, and nothing moves the aircraft except two fingers, which then turn it too.
- It always turns around the middle, unless the user knows about the double-click. Close to a wing tip, a small turn takes it out of the screen.

## How it goes
| | Without a brush | With a brush |
|---|---|---|
| Turn | Drag | Right-drag |
| Move | Right-drag, middle-drag or Space and drag | Middle-drag or Space and drag |
| Zoom | Wheel, towards the pointer | The same |
| Roll | Alt and turn | Alt and turn |
| Fingers | One turns. Two move, zoom and roll at once | One paints. Two move, zoom and roll at once, and three turn |
| Keys | Arrows turn, Shift and arrows move, `,` and `.` roll, `+` and `-` zoom | The same, with the focus on the viewer |

- **No limits.** It goes all the way around in every direction, upside down too.
- **It turns around what is under the pointer** when the drag begins. In an empty place, around the middle of the aircraft.
- **A small cube of directions** in a corner of the 3D view: nose, tail, left, right, top, belly. A click goes there, level, with the whole aircraft in sight. The keyboard gets a list of the same six. It also says which side one is looking at.
- **Level** puts the horizon straight without changing the place. **Reset view** does the same as today.
- **Light goes with the view** when the aircraft is upside down, so the belly is never black. The right way up, it stays as it is.
- The Views and Texture modes move and zoom freely already. They get Space and drag, and middle-drag, so that the hand does the same everywhere. They do not turn: their drawing is the side they are named after.

## What it changes
| Where | Change |
|---|---|
| Spec 002 | "The aircraft never turns upside down" no longer holds |
| Spec 009 | With a brush, two fingers move instead of turning. Three turn |

## How it is made
The camera keeps a rotation of its own instead of two angles. `OrbitControls` cannot do that, so the 3D view gets its own small control in `apps/web/src/app/viewer/`. The flat views keep the one they have. Nothing changes in the engine, the projects or the download.

`free-camera.ts` holds the maths and `free-controls.ts` the hands. The camera turns sideways around a pole that only leans when the view is rolled, so dragging never tilts the horizon by itself.

The space bar only moves the view while the pointer is over it and was the last thing to move. For whoever goes around with the keyboard, it still presses buttons.

## Not here
Flying through the aircraft, several 3D views at once, and saving views.

## Acceptance
- **AC-018-1** Dragging in one direction goes all the way around, over the top and back to the start, without a stop or a jump.
- **AC-018-2** With a brush chosen, the aircraft turns, moves, zooms and rolls without changing the tool, with the mouse, with the keyboard and with fingers.
- **AC-018-3** The point under the pointer when a turn begins stays where it was on the screen, within 2 px.
- **AC-018-4** Each side of the cube shows that side, level, in under 300 ms. For those who ask for less motion, at once.
- **AC-018-5** Upside down, strokes, marks and shapes land where the pointer is, and their frames too.
- **AC-018-6** Moving stays at 60 fps on integrated graphics, and nothing is drawn while nothing moves.
- **AC-018-7** The aircraft cannot get lost: Reset view always brings it back, and moving stops before it leaves the screen.
