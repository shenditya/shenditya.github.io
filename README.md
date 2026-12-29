# Shendy's World

Portfolio of Shendy Aditya S. A longboard ride down a coast road, with a stop for each app. Plain HTML, CSS and JavaScript modules: no build step.

- `index.html`: all the words, links and screenshots. The ride reads its stops from the `<article data-stop>` blocks here, so edit text in one place.
- `js/path.js`: the road, the land and where each stop stands.
- `js/scenery.js`: road, plants, houses, boards. Board colours are in `FACE`.
- `js/fx.js`: day and night light, sky, sea, PBR surfaces, volumetric light, emissive bloom and the colour grade (`look`). A material blooms by how much its `emit` says.
- `tex/`: PBR surfaces, one picture each: colour, normal x, normal y, roughness and occlusion stacked top to bottom. `ground` and `rock` are ambientCG scans (Ground037, Rock023, CC0); the rest were baked for this site. Set names are in `SETS` in `js/fx.js`.
- `tex/bake.webp`, `tex/spill.webp`: light baked along the road (sun shadow, open sky, street lamps, then neon colour). Bake again if trees, houses or boards move.
- `tex/leaf`, `frond`, `sprites`: cut-out leaves with normal maps, and the 16-frame slide dust.
- `js/field.js`: grass and flowers, placed by the vertex shader around the rider.
- `js/mirror.js`: planar reflections for the wet road and the sea.
- `js/face.js`: Shendy's head, modelled after the portrait.
- `js/body.js`: his clothes, sculpted as one surface and bent by a skeleton: sweater, trousers, shoes, backpack and straps.
- `js/rider.js`, `js/main.js`, `js/sound.js`: rider, controls and camera, sound.
- `vendor/`: three.js 0.170 (MIT). `fonts/`: Overpass (OFL).

Run it locally with `python3 -m http.server`, then open http://localhost:8000. Link straight to a stop with `#jaklingko`, `#contact` and so on, or `#read` for the plain page.

Inspired by [Low Sun](https://claude.ai/artifact/Ad1AgixsAzWAp4y6p6zkCA) by [@brandongalang](https://x.com/brandongalang/status/2135105706399613052). The code and 3D scene here are written from scratch.
