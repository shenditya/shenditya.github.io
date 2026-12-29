# Shendy’s jelly house

A portfolio as an isometric house where everything is clear jelly. Static files, no build step: serve the folder, or push it to GitHub Pages.

- `index.html`: all the words, the six room sections and the app details. Edit text here.
- `js/house.js`: the rooms and everything in them. `CAPS` holds the cap colours.
- `js/shapes.js`: soft boxes, lathes, letters and melted shapes.
- `js/jelly.js`: the jelly renderer (thickness, refraction, coloured shadows, day and night).
- `js/physics.js`: items pushing each other, and the balloon pool (`POOL` is its size, `MAX` and `START` the number of balloons).
- `js/gizmo.js`: the X, Y and Z arrows on a picked-up item.
- `js/boom.js`: what happens when you tap the fridge.
- `js/main.js`: wobble, scrolling between rooms, touch, the beat.
- `js/sound.js`: drums, guitar and wobbles, all synthesised.
- `vendor/`: three.js r170 (MIT). `fonts/`: Bagel Fat One and Instrument Sans (OFL).

Visitors can hide the text, turn the house, orbit and zoom it, move things in X, Y and Z or stack them within a room, and send Shendy to any room by tapping it or carrying him. Their layout, cap and found secrets are kept in their own browser only (`localStorage`). The four secrets are in `js/main.js`, under "four secrets".
