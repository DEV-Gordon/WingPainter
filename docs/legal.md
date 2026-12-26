# Origins and licences

| Asset | Origin | Licence | In this repository |
|---|---|---|---|
| Code, patterns, schemes, interface | Ours | MIT | Yes |
| `packages/game-files` | Ours, with the decoder of WT Skin Studio by its authors, and readers that follow its own, ported from Dagor Asset Explorer | GPL-3. The published app, which includes it, is GPL-3 as a whole | Yes |
| Drawings in `public/img` | A-10 and F-15 by Kaboldy; Su-25 based on a drawing by Kaboldy; F/A-18 by NASA | CC BY-SA, with credit; NASA, public domain | Yes, except the F-16 until its source is known |
| Pictures in `docs/images` | Our interface and our own models | CC BY-SA where they show the Su-25 | Yes |
| `own-models/` | Shapes drawn by us from published plans. The texture coordinates were fitted to the layout of the game's sheet | See its README | Yes |
| `public/img/icon.svg` and `icon-180.png` | Drawn by us | MIT | Yes |
| `public/img/card.png` | Our own Su-25, painted by our engine, for links to the site | CC BY-SA 3.0, based on a plan by Kaboldy | Yes |
| `public/cover/su-25.glb` | Our own Su-25, lighter and painted by our engine, for the first screen. Its sheet is laid from its shape alone, without the texture coordinates fitted to the game's | CC BY-SA 3.0, based on a plan by Kaboldy | Yes |
| `public/licences/` | The texts of the GPL-3 and of our MIT licence | | Yes |
| Fonts | Google Fonts | OFL or Apache 2.0 | Yes, with their licences |
| `data/catalog.json` | Names, countries, ranks and file names of the game's aircraft, from War-Thunder-Datamine | Facts about the game | Yes |
| `public/platforms/`: position maps, covers, views, `platform.json` | Measured on the game's meshes | | No |
| `reference/screens/`; in `tests/golden/`, the sheets, `map-decode.json` and `geometry.json` | Show or hold those measurements | | No |
| The user's `_n.tga` | The game's | | Never. It stays in the user's browser |
| Skins the user brings from their `UserSkins` (spec 017) | The game's, or of whoever made them | | Never. They stay in the user's browser, and out of project files |

## Rules for the code
- The site must not contain, download or send game archives. It may read the ones the user points to, in their browser, and never writes there (spec 012).
- The app never takes the paint of an aircraft out of the packs of the game. It only reads the names and sizes of textures (spec 016).
- What is marked No or Never above is git-ignored, and so is the F-16 drawing.
- A build for the public must fail if it holds anything from `public/platforms/`, or any model but `cover/su-25.glb`.
- Pictures in `docs/images` never show a model of the game.
- The footer always shows: "Not affiliated with Gaijin Entertainment", plus the credits of the drawings.
- The product name never includes the game's name.
