# Origins and licences

| Asset | Origin | Licence | In this repository |
|---|---|---|---|
| Code, patterns, schemes, interface | Ours | MIT | Yes |
| `packages/game-files`, from spec 012 on | Ours, with the decoder of WT Skin Studio by its authors | GPL-3. The published app, which includes it, is GPL-3 as a whole | Yes |
| Drawings in `public/img` | A-10 and F-15 by Kaboldy; Su-25 based on a drawing by Kaboldy; F/A-18 by NASA | CC BY-SA, with credit; NASA, public domain | Yes, except the F-16 until its source is known |
| Pictures in `docs/images` | Our interface and our own models, with the F-15 drawing by Kaboldy | CC BY-SA where they show the drawing or the Su-25 | Yes |
| `own-models/` | Shapes drawn by us from published plans. The texture coordinates were fitted to the layout of the game's sheet | See its README | Yes |
| `public/licences/` | The texts of the GPL-3 and of our MIT licence | | Yes |
| Fonts | Google Fonts | OFL or Apache 2.0 | Yes, with their licences |
| `data/catalog.json` | Names, countries, ranks and file names of the game's aircraft, from War-Thunder-Datamine | Facts about the game | Yes |
| `public/platforms/`: position maps, covers, views, `platform.json` | Measured on the game's meshes | | No |
| `reference/screens/`; in `tests/golden/`, the sheets, `map-decode.json` and `geometry.json` | Show or hold those measurements | | No |
| The user's `_n.tga` | The game's | | Never. It stays in the user's browser |

## Rules for the code
- The site must not contain, download or send game archives. It may read the ones the user points to, in their browser, and never writes there (spec 012).
- What is marked No or Never above is git-ignored, and so is the F-16 drawing.
- A build for the public must fail if it holds anything from `public/platforms/`.
- Pictures in `docs/images` never show a model of the game.
- The footer always shows: "Not affiliated with Gaijin Entertainment", plus the credits of the drawings.
- The product name never includes the game's name.
