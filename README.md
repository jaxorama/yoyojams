# YoYoJams!

Speed trainer for guitar and 4-string bass, with drum grooves: finger exercises, scales, power chords or bass lines, and songs. A plain static site: no build step and no dependencies.

- `npm start` runs it at http://localhost:5180
- `npm run start:lan` also serves it to other devices on your network, such as an iPad
- `npm test` checks the scale shapes, chords, bass lines, tempo plans and grooves
- `npm run samples` re-renders the drum kit. To use recorded drums, replace the WAVs in `site/samples` (same names)

Everything to publish is in `site/`. History is kept in each browser; use Progress > Backup to move it.

Shortcuts: Space play/stop, Up/Down tempo (Shift for 5), T tap, N nailed it, F too fast, 1-7 scale shape.

Deploy to Cloudflare: `npm run deploy` (needs the `cf` CLI: `npm install --global cf`, then `cf auth login`).
