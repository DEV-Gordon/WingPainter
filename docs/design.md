# Design

Screens: `reference/screens/` (not in the public repository, because they show models of the game). Use them as the target, not as a rough idea. The look is a mission-planning desk: neutral greys, one quiet bone accent, no decoration. The only colour on the screen is that of the skin.

## Colour
One accent. It marks two things only: the main action (Download, Start painting) and what is selected. Never use it for text or decoration. The greys have no blue in them, so that they do not change how the paint is seen.

| Token | Dark (default) | Light | Use |
|---|---|---|---|
| `--panel` | `#1a1b1b` | `#ecedeb` | Panels and page |
| `--btn` | `#262727` | `#fbfbfa` | Buttons and fields |
| `--view` | `#5c5e5d` | `#c2c4c2` | Behind the aircraft |
| `--viewink` | `#ffffff` | `#1f2020` | Text over that |
| `--line` | `#323333` | `#d0d2cf` | Separators |
| `--line2` | `#5a5c5b` | `#989a98` | Control borders |
| `--ink` | `#dedfdd` | `#1f2020` | Text |
| `--muted` | `#a0a29f` | `#575957` | Secondary text |
| `--off` | `#6e706e` | `#a7a9a7` | Disabled icons |
| `--sel` / `--selink` | `#565856` / `#ffffff` | `#4a4c4a` / `#ffffff` | Active tab and tool |
| `--accent` / `--accink` | `#d8cfb9` / `#1a1b1b` | `#5f5744` / `#ffffff` | Main action, selection |
| `--rowsel` | `#343534` | `#d6d7d4` | Selected row |
| `--tint` | `#242525` | `#e1e2e0` | Notices, drop area |
| `--well` | `#3a3b3a` | `#dadbd9` | Behind thumbnails |
| `--grid` | `#6a6c6b` | `#b4b6b4` | Grid in Views |
| `--ctl` | `#b4b4af` | `#4a4c4a` | Sliders and checkboxes |
| `--bad` | `#ea9a8c` | `#a3271b` | Errors |

The theme follows a `data-look` attribute on the root. Dark is the default even if the system is light. Remember the choice.

## Type
B612, drawn for the screens of Airbus cockpits. Regular 400 and bold 700. Bold is only for titles and for what is selected. Interface 12 px, dialog titles 17 px, aircraft name 26 px. Sentence case everywhere: no capitals for labels, no wide letter-spacing.

## Shape
Corners of 2 px. Borders of 1 px. No shadows, no gradients. The main action is as high as the other buttons. Icons are strokes of 1.5 px on a 20 px grid. Controls 28 to 32 px high with a mouse, at least 36 px with a finger. On `--rowsel`, text is always `--ink`: `--muted` does not stand out enough.

## Editor layout
- **Header, 42 px:** WingPainter (goes home), File, undo, redo, skin name in the middle, theme, How to install, Download.
- **Left, 212 px:** layers from top to bottom, Add, and the platform at the foot with Change.
- **Centre:** one bar over the aircraft: Look, Level, the zoom, Reset view, Compare and Hide panels on the left, and 3D, Views and Texture at the right end. The help for the mouse is written on the background, at the bottom, without a bar, and goes away after eight seconds. The first time, a card over the aircraft says four short steps, each beside what it is about; it never blocks anything. In 3D, a small cube in the top right corner says which side is in front and goes to the others.
- **Right, 256 px:** settings of the selected layer. It scrolls by itself; the page never scrolls. At most two of its parts fold.

| Width | Layout |
|---|---|
| over 1180 | As above |
| 900 to 1180 | Same, narrower: 184 and 244 px |
| 560 to 899 | Aircraft on top (54 %), layers and settings side by side below |
| under 560 | One column. It works, but it is not a goal |

## Words
Plain verbs and short labels. A button keeps its name through the whole flow. Errors say what happened and what to do, without apologising. Sizes in feet, or inches under one foot.
