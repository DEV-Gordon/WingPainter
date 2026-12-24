# Reference

`prototype/`: the working prototype, in plain JavaScript on React, made to try ideas fast. It needs `public/platforms/`, which is not in the public repository: without it, it stops at "No aircraft found". With it, serve the root of the repository and open `/reference/prototype/`:
```
python3 -m http.server 8080
```
It paints and downloads for real, with every aircraft in `public/platforms/`. Carlos can use it until the new app replaces it.

| File | What to take from it |
|---|---|
| `engine.js` | Everything: the maths to port |
| `editor.js` | Behaviour: `down`, `move`, `startStroke`, `upgrade`, `clean`, `download`, `imageArt` |
| `aircraft.js` | Behaviour of the first screen: search, filters, order, states, delete |
| `runtime.js`, `index.html` | How platforms are loaded. The rest, only the words and the look |

`screens/` (not in the public repository, because it shows models of the game): how each screen must look, at 1440 × 900, and a tablet at 820 × 1180.
