# Deepmere

**Descend beneath a mountain lake and relight the Great Lamp of a lost underground city.**

Deepmere is an original 3D adventure in the spirit of the classic underground text adventures, played entirely in the browser. You never walk freely. At every place you stand in one spot, look around a fully 3D scene, and choose what to do next from a compass dial and an action wheel.

**Play:** https://bdesbrisay.github.io/deepmere/

## How it plays

- **Look around** by dragging (or by moving your phone, with device motion on).
- **The dial turns with you.** Exits sit on the dial where they really are, relative to the way you face. Face south and the boathouse to the east appears on the *left*. Turn toward it and it slides to the top.
- **Interact** with the hand in the center of the dial, or tap anything in the world. Pick a thing, then a verb, or use an item from your bag on it.
- **Goal:** find the five treasures of the Lanternwrights, set them in the basin in the Hall of the Gate, and kindle the Great Lamp. 100 points, 12 locations.

Keyboard: W/A/S/D or arrows move · Q/E turn · R/F up/down · Space interact · B bag · H hint · Esc back.

## Features

- 12 hand-built 3D locations, all procedural: geometry, PBR textures, sky, water and particles are generated at runtime. No image or model downloads.
- Procedural sound: ambience, drips, bells and effects synthesized with WebAudio.
- Mobile first: touch look, gyro look, portrait and landscape layouts, safe-area aware. Adaptive quality lowers resolution and effects automatically if frames drop. Manual Fast / Balanced / Beautiful setting in the menu.
- Autosave to the browser, plus **share links** that carry your whole journey in the URL.
- Fully static: deploys free on GitHub Pages.

## Develop

```bash
npm install
npm run dev      # local dev server
npm run build    # production build in dist/
```

Pushing to `main` deploys to GitHub Pages through `.github/workflows/pages.yml` (Settings → Pages → Source: GitHub Actions).

## Layout

- `src/game/world.js` – rooms, objects, puzzles and all the writing
- `src/game/game.js` – rules, hints, ranks, save/share encoding
- `src/engine/` – renderer, look controls, procedural textures, scene kit
- `src/scenes/` – one builder per location
- `src/main.js` – UI: dial, action wheel, narrative, menus
- `src/audio.js` – synthesized sound

Made with [Three.js](https://threejs.org) and Vite. MIT licensed.
