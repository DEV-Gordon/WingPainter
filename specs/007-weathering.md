# 007 Weathering

Screen `05`. A layer, off by default, with four strengths and one variation.

- **Soot:** behind the engines and the gun. **Fading:** sun-bleached, stronger on top. **Dirt:** streaks along the airflow, mud behind the wheels, scuffs where people walk.
- **Panel lines and rivets, optional.** The user brings `<file>_n.tga`, which their own game writes. The panel says what it is for and asks for one thing: to press the wand next to User skin, in Customization. Then it finds the file in `UserSkins/template_<file>` by itself, or the user brings it (spec 020). It stays in the browser, once per platform. With it, dirt also gathers in the joints and streaks start on real rivets.

Lines and dirt darken the colour that is below. They never replace it.

## Acceptance
- **AC-007-1** Everything but panel lines works without the file.
- **AC-007-2** Soot starts at the ring of the nozzle, never in front of the engine or above it.
- **AC-007-3** Reading the file takes under 3 s and does not freeze the page.
- **AC-007-4** The colour file, or another aircraft's file, gives a message that says which one to look for.
- **AC-007-5** The file is never in a project file nor in the download.
- **AC-007-6 (Carlos, in the game)** Lines fall on the real joints; soot looks right from up close.
