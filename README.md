# Shendy’s jelly house

A portfolio as an isometric house where everything is clear jelly. Static files, no build step: serve the folder, or push it to GitHub Pages.

- `index.html`: all the words, the seven room sections and the app details. Edit text here.
- `js/house.js`: the rooms and everything in them. `CAPS` holds the cap colours.
- `js/shapes.js`: soft boxes, lathes, letters and melted shapes.
- `js/jelly.js`: the jelly renderer (thickness, refraction, coloured shadows, day and night).
- `js/physics.js`: items pushing each other, and the balloon pool (`POOL` is its size, `MAX` and `START` the number of balloons).
- `js/gizmo.js`: the X, Y and Z arrows. Hold an item still to show them, tap to hide them and let it fall.
- `js/boom.js`: the burst from the fridge and the wardrobe (three quick taps; one tap opens the door) and from the bookshelf (three quick taps; one tap opens its menu). The words on the blocks are in `MORE` in `js/house.js`.
- The greeting card in the mailbox is at the end of `index.html` (`id="greet"`).
- `js/attic.js`: what comes when you zoom out, one thing after another: walls and attic, roof, lawn, fence, trees, lamps, and after a hard pull the gift box. The order and distances are in `TURNS` in `js/main.js`.
- Lights: `LT` in `js/main.js` lists every lamp (where it hangs, colour, strength). `airM` in `js/jelly.js` draws the glow around them.
- `js/main.js` also holds `DO`: which things he can sit, sleep or play on, and where.
- `js/main.js`: wobble, scrolling between rooms, touch, the beat.
- `js/sound.js`: drums, guitar and wobbles, all synthesised.
- `vendor/`: three.js r170 (MIT). `fonts/`: Bagel Fat One and Instrument Sans (OFL).

Visitors can hide the text, turn the house, orbit and zoom it, move things in X, Y and Z or stack them within a room, and send Shendy to any room by tapping it or carrying him. Their layout, cap and found secrets are kept in their own browser only (`localStorage`). The eight secrets are in `js/main.js`, under "eight secrets".
