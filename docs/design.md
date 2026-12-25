# Design

Screens: `reference/screens/` (not in the public repository, because they show models of the game). Use them as the target, not as a rough idea. The look is a mission-planning desk: hangar greys, one brass accent, no decoration.

## Colour
One accent. It marks two things only: the main action (Download, Start painting) and what is selected. Never use it for text or decoration.

| Token | Dark (default) | Light | Use |
|---|---|---|---|
| `--panel` | `#1f2427` | `#eceeed` | Panels and page |
| `--btn` | `#2a3135` | `#fbfcfb` | Buttons and fields |
| `--view` | `#5f686c` | `#c0c7c9` | Behind the aircraft |
| `--viewink` | `#ffffff` | `#1d2326` | Text over that |
| `--line` | `#363e42` | `#cdd3d3` | Separators |
| `--line2` | `#566267` | `#96a2a6` | Control borders |
| `--ink` | `#dde1e0` | `#1d2326` | Text |
| `--muted` | `#9ba6a9` | `#546066` | Secondary text |
| `--off` | `#667277` | `#a5afb2` | Disabled icons |
| `--sel` / `--selink` | `#566870` / `#ffffff` | `#44535b` / `#ffffff` | Active tab and tool |
| `--accent` / `--accink` | `#c9a65a` / `#17191a` | `#7d5f1b` / `#ffffff` | Main action, selection |
| `--rowsel` | `#343d42` | `#d3dadb` | Selected row |
| `--tint` | `#283034` | `#e1e6e6` | Notices, drop area |
| `--well` | `#3b4449` | `#d9dfdf` | Behind thumbnails |
| `--grid` | `#6a7377` | `#b3bbbe` | Grid in Views |
| `--ctl` | `#a3b0b5` | `#44535b` | Sliders and checkboxes |
| `--bad` | `#ea9a8c` | `#a3271b` | Errors |

The theme follows a `data-look` attribute on the root. Dark is the default even if the system is light. Remember the choice.

## Type
B612, drawn for the screens of Airbus cockpits. Regular 400 and bold 700. Interface 12 px, dialog titles 17 px, aircraft name 26 px. Sentence case everywhere: no capitals for labels, no wide letter-spacing.

## Shape
Corners of 2 px. Borders of 1 px. No shadows, no gradients. Icons are strokes of 1.5 px on a 20 px grid. Controls 28 to 32 px high with a mouse, at least 36 px with a finger. On `--rowsel`, text is always `--ink`: `--muted` does not stand out enough.

## Editor layout
- **Header, 42 px:** WingPainter (goes home), File, undo, redo, skin name in the middle, theme, How to install, Download.
- **Left, 212 px:** layers from top to bottom, + to add, and the platform at the foot with Change.
- **Centre:** 3D, Views, Texture. The status line under it explains the mouse for the tool in use. In 3D, a small cube in the top right corner says which side is in front and goes to the others.
- **Right, 256 px:** settings of the selected layer. It scrolls by itself; the page never scrolls.

| Width | Layout |
|---|---|
| over 1180 | As above |
| 900 to 1180 | Same, narrower: 184 and 244 px |
| 560 to 899 | Aircraft on top (54 %), layers and settings side by side below |
| under 560 | One column. It works, but it is not a goal |

## Words
Plain verbs and short labels. A button keeps its name through the whole flow. Errors say what happened and what to do, without apologising. Sizes in feet, or inches under one foot.
