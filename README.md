# Starfall

A one-canvas arcade game. You steer a ship with the mouse, dodge incoming waves, and graze enemies for bonus points instead of running away from them. No libraries, no build step.

## Play

1. Open `index.html`.
2. Pick a ship, then fly with your mouse.
3. Grazing an enemy without touching it scores a near-miss bonus.
4. Combos build while you keep surviving, and time out if you play too safe.
5. Waves spawn faster and move quicker the longer you last.

## How it's built

`game.js` is a single IIFE around a `requestAnimationFrame` loop, starting with a frozen `CFG` block for pacing. Particles are pooled and capped at 220, with screen shake, a scrolling pseudo-3D grid horizon and a fixed ice-blue palette. Rendering is Canvas 2D; the menus sit in the DOM above the canvas.

## Run

Open the file directly, or serve the folder if your browser blocks local audio:

```bash
python -m http.server 8000
```
