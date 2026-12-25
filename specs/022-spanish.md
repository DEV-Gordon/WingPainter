# 022 Spanish

Written on 2026-12-25. Carlos accepted the idea that day (D24) and asked for it to be done without waiting for him, so its details are open to change.

The whole interface in English and in Spanish, with a button to go from one to the other.

## The button
In the header of every page, next to the one for light and dark. It says the language it goes to: **ES** when the page is in English, **EN** when it is in Spanish. To a screen reader it says "ES, español" or "EN, English".

- The page changes at once, without loading again: what is open, what is selected and what can be undone stay as they are.
- The first time, the language is the one of the browser: Spanish if it asks for Spanish, English for the rest. After pressing the button, the choice is remembered.
- The page says its language to the browser (`lang`), for screen readers and for automatic translators.

## What is translated
Everything the app says: buttons, panels, hints, errors, what only screen readers hear, the names of schemes, patterns, tips, shapes, fonts and finishes, the countries, the guide to install a skin, the credits and the label of the pictures.

What stays as it is:

- What the user writes: names of skins and of layers, and texts.
- The names of aircraft, and those of folders and files.
- **The names that a skin gets by itself**, "Su-25 Tactical". They go to the game as a folder and in the project file, and the app knows by them that nobody wrote one. If they changed with the language, a skin would change its name by being looked at.
- "Paint 1", the name that a layer gets by itself, is read as "Pintura 1" and is kept as "Paint 1".
- What the project file and the browser keep. A skin made in Spanish opens the same in English.
- **"User skin"**, the name of that button in the game, because its Spanish one could not be checked. "Customization" is "Personalización", as in the game.
- An error or a notice that is already on the screen stays in the language it was said in, until it goes away.

In Spanish the measures are in metres and centimetres, and in English in feet and inches, as before.

## Tone
Direct, with "tú", and in a Spanish that is not from any one country: **Descargar**, **Deshacer**, **Capas**. As `docs/design.md` says for English: plain verbs, sentence case, and errors that say what happened and what to do. Numbers have the point or the comma of the browser, as now.

## How it is made
- The English text is in the code, where it is used, and is also its key: `{{ 'Layers' | t }}` in a template, `say('Layers')` outside. The code stays readable and there is no list of invented keys. Places for values are written `{}`, in the same order in both languages.
- `apps/web/src/app/language/es.ts` holds the Spanish for each text.
- A text without translation shows in English, and breaks a test.
- It needs no new library. The Spanish texts are a file of their own, which only who reads in Spanish loads: the first screen has a limit of size (spec 010). It is kept with the rest of the site, so it also works without network.
- Code, comments, commits and documents stay in English.

## Not here
Other languages. The way is open: one more file and a menu in place of the button.

## Acceptance
- **AC-022-1** The button is in every page. It changes everything on the screen without loading the page, and the skin, the selected layer, the view and undo stay.
- **AC-022-2** A browser in Spanish starts in Spanish, any other in English, and the choice of the user wins the next time. `lang` says which one.
- **AC-022-3** Every text of the app has its Spanish, with the same places for values, and the list has none that nobody uses. No template has loose text.
- **AC-022-4** A walk through all the screens in Spanish finds nothing in English, neither on the screen nor in what screen readers hear.
- **AC-022-5** In Spanish nothing is cut and the page does not scroll, at 1024 × 768 and at 820 × 1180, with fingers and with a mouse.
- **AC-022-6** The language is not in what is saved: the same skin gives the same project file and the same ZIP in both.
- **AC-022-7 (Carlos)** Read the screens in Spanish and mark whatever sounds wrong.
