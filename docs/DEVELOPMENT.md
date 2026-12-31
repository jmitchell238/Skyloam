# Development

No packages to install. Node is needed for the build and the tests.

```bash
node build.mjs site          # writes index.html, the page that GitHub Pages serves
node tests/run.mjs           # checks
python3 -m http.server 8080  # then open http://localhost:8080
```

`index.html` is built. Change the files in `src/` and `site/`, never `index.html` itself.

## Layout

| Path | Contents |
|------|----------|
| `src/` | The game. The number at the front of each file sets the order they are joined in. |
| `src/00` to `35` | Blocks, regions, textures, land, structures, block meshes. Most of it runs in web workers. |
| `src/50` to `76` | Shaders, renderer, models, world, creatures, game rules |
| `src/80` to `99` | Sound, screens, input, start-up |
| `site/` | What only the website has: install tags, fonts, the Arcade Hub button, the offline copy |
| `js/config.js` | `GAME_VERSION`. The Arcade Hub reads it from here. |
| `sw.js` | Service worker. It opens the newest page, or the saved one when offline or slow. |
| `tools/make_icons.py` | Draws the app icons (needs Pillow) |

`node build.mjs` with no word after it writes `dist/index.html`, the same game as one file with none of the website parts.

All textures, models and sounds are made in code.

## Releasing

1. Bump `GAME_VERSION` in `js/config.js` (`MAJOR.MINOR.PATCH`, three-digit patch).
2. Run `node build.mjs site`, then `node tests/run.mjs`.
3. Push to `main`. GitHub Pages serves it a minute or so later.

## Saves

Worlds are in IndexedDB, in a database called `skyloam` (`worlds` and `kv`). Updating or clearing the offline copy does not touch them. Every world record has `v: 1`. Keep reading old versions if the format changes.

Backup files are written and read in `src/78-backup.js`. The first line is `SKYLOAM WORLD 1`; raise that number only when an older game could not read the file, and keep reading the old ones. A file can come from anyone, so `checkWorld` builds a new world from known, checked fields. When a world gets a new field, add it to `KEEP` and to `checkWorld`, or backups lose it.
