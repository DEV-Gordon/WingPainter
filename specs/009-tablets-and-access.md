# 009 Tablets and access

Screen `13`. Layout in `docs/design.md`.

- **Fingers:** one paints or drags, two zoom, move and roll, three turn (spec 018). The second finger cancels the stroke the first one began. After a pen touches the screen, fingers only move the view, so the palm does not paint.
- **Pen:** paints. Pressure changes the strength (new: the prototype ignores it).
- **Hover** never hides something a finger needs.
- **Keyboard:** everything can be reached; focus is visible; dialogs keep the focus and Esc closes them; shortcuts do not fire while typing.
- **Screen reader:** the viewer has a text description; tools say if they are pressed; progress and errors are announced.
- **Reduced motion:** no camera easing.

## Acceptance
- **AC-009-1** At 1024 × 768 and 820 × 1180 nothing is cut and the page does not scroll.
- **AC-009-2** A pinch in the middle of a stroke leaves no paint.
- **AC-009-3** Targets are at least 36 px with a finger.
- **AC-009-4** No serious findings with axe on both screens, in both themes.
- **AC-009-5** With only the keyboard: choose an aircraft, a scheme, a name, and download.
- **AC-009-6 (Carlos)** Tried on his real tablet.
