# Ground texture system

This build combines two layers:

1. `assets/ground_tiles.png`: 16x16 hand-authored pixel tiles, 8 variants for each of the five biomes (forest, lake, cave, maze, castle).
2. Procedural dressing in `js/game.js`: stable coordinate-hashed moss, leaf litter, mineral glints, water ripples and garden flecks. These details are deterministic, so they do not flicker between frames.

The tile atlas is loaded as `assets/ground_tiles.png`; keep the assets folder alongside `index.html`.
