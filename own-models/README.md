# Own models

Aircraft drawn by us from published plans.

| Model | Plan | Licence of the model |
|---|---|---|
| `su-25.glb` | [Kaboldy](https://commons.wikimedia.org/wiki/User:Kaboldy), Wikimedia Commons, CC BY-SA 3.0 | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/): give credit and share changes under the same licence |
| `fa-18a.glb` | [NASA EG-0037-01](https://commons.wikimedia.org/wiki/File:Проекции_F_A_18_hornet.gif), public domain | MIT, like the code |
| `f-35a.glb` | F-35 Joint Program Office, three views, public domain: [top](https://commons.wikimedia.org/wiki/File:F-35A_Top.jpg), [side](https://commons.wikimedia.org/wiki/File:F-35A_Side.jpg), [front](https://commons.wikimedia.org/wiki/File:F-35A_Front.jpg) | MIT, like the code |
| `f-84f.glb` | [USAF technical order](https://commons.wikimedia.org/wiki/File:Republic_F-84F_Thunderstreak_3-view_line_drawing.png), public domain | MIT, like the code |

Each file has three meshes: `paint`, `glass` and `dark`. Metres: x forward, y up, z right.

## What comes from the game
The shapes do not. The texture coordinates do: they were fitted to the layout of the game's sheet, with the game's mesh as a guide, so that the paint falls in the right place. The position of the aircraft around the origin was matched to it too.

## Known gaps
No pylons, antennas, landing gear or pilot. On the F/A-18A the paint is shifted in a patch near each wing tip, at the aileron.

## On the site
`public/cover/su-25.glb` is the aircraft that turns on the first screen. `node own-models/source/cover.js`, from the root, makes it out of `su-25.glb`: lighter, painted by the engine, and with a sheet of its own that has nothing of the game. It has the licence of the Su-25.

## Source
`source/` holds one script for each shape, with the measurements read on the plan, and `wrap.py`, which lays the texture coordinates:
```
pip install -r requirements.txt
python wrap.py f_35a <guide.glb> out.glb
```
The guide is a mesh of the game. It is not in this repository.
