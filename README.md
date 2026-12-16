# Birthday Quest — Emerald Forest rebuild

This package replaces the previous mixed-biome map with one fixed Emerald Forest map.

## Changes
- One biome across the whole map; no seasonal or biome palette switching.
- A continuous winding cobblestone route with a fixed oval lake and shoreline.
- Grass uses subtle deterministic texture flecks rather than random full-tile patches.
- Trees and shrubs use fixed coordinates instead of random scatter.
- Tree collision is restricted to the trunk area; foliage can overlap visually without blocking the player.
- Existing quest interactions and character systems are retained.

## Deploy to GitHub Pages
1. Back up the current repository.
2. Replace the repository's root `index.html` with this `index.html`.
3. Commit and push to the branch used by GitHub Pages.
4. Wait for the Pages deployment workflow to finish, then refresh the game page.
