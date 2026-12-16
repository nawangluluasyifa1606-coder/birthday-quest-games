# Birthday Quest v13 — 64px Terrain Rebuild

This rebuild uses the supplied terrain sheet as a 16×16 atlas of 64×64 px cells.
The original character, portrait, and tree atlases are retained.

## Files
- `index.html` — game and existing quest/UI logic
- `assets/terrain_64_tileset.png` — cleaned 16×16 terrain atlas (64px cells)
- `assets/Maps.png` — tree and shrub atlas
- `assets/portraits.png` — portrait atlas
- `assets/sprites.png` — character sprite atlas

## GitHub Pages
Upload the contents of this folder to the repository root, then enable Pages from `main` / `(root)`.

## Notes
The terrain renderer now samples the 64px atlas for grass, dirt, stone paths, and water, with deterministic tile variation. This is a first rebuild pass: test it in GitHub Pages, especially character scale, object interactions, and biome transitions on mobile. No rain or automatic season cycle is implemented.

## v13 – Single-biome hand-mapped forest
- Uses one Emerald Forest biome throughout the overworld.
- The pond, grass field, and winding cobblestone trail are authored from fixed grid coordinates.
- Ground, water, and stone path use the supplied 64×64 terrain atlas cells scaled to the 16×16 world grid.
- Tree trunks are solid collision obstacles; shrubs remain decorative/passable.
