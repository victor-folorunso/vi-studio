# Vi Studio on the web

The same Studio, built for the browser and published by GitHub Pages at
`https://victor-folorunso.github.io/vi-studio/`. It is a project site of the `vi-studio` repository
only: nothing is written to any other repository.

## How it differs from the desktop app

| | Desktop | Web |
|---|---|---|
| Projects | Folders on the computer | Saved in the browser (IndexedDB); File → Download Project makes a `.zip`, Open Project File takes a `.zip` or a `.vi` |
| Preview | Expo dev server (Metro), Expo Go by QR | The web player, in the page or full screen in a new tab |
| `config: packages:` | Installed into the preview | Not available (a note in Output) |
| Terminal, Git, store builds, Assistant | Yes | No: they need the computer |
| Phones | No | Yes: one view at a time (Files, Code, App, Output) |

Nothing leaves the browser: there are no accounts and no server.

## How it works

- `studio/src/lib/tauri.ts`: outside Tauri, every command goes to `studio/src/lib/web/backend.ts`
  instead, which answers the same commands (same names, arguments and results) from IndexedDB
  (`web/db.ts`). The rest of Studio doesn't know the difference.
- `web/templates.ts` bundles `templates/` and the default icon; `web/projectFile.ts` zips and unzips.
- The preview: Studio compiles the project as usual, then turns the generated TypeScript into plain
  JavaScript (sucrase) and stores it with the project's images and sounds in IndexedDB `vi-player`.
  The **web player** (`studio/player/Player.tsx`) is the preview template built once with Expo for
  the web; it runs that code with React, React Native Web and the Vi runtime built in, and reloads
  when a newer build is stored (BroadcastChannel `vi-player`).

## Building

```bash
cd preview-template && npm ci       # the player is built from the preview template
cd studio && npm ci
npm run build:web                   # player-dist/ then build-web/ (base path /vi-studio)
npm run dev:web                     # http://localhost:1420/vi-studio/ (build:player first)
```

`VI_WEB_BASE` changes the base path. `.github/workflows/website.yml` builds and publishes on every
push to `main` that touches Studio, the compiler, the runtime, the templates or the docs. The desktop
build (`npm run build`, `tauri build`) is unchanged and never includes the player.
