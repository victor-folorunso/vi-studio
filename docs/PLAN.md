# Vi Studio: build plan

Status: **draft, waiting for approval.** No code has been written yet.

Goal: a desktop IDE for Vi. You write Vi code on the left. On the right, a phone-shaped frame shows the app running live as Expo web. A QR code opens the same app on a real phone.

---

## 1. Decisions

### 1.1 What Vi builds
Vi compiles to **React Native (Expo) TypeScript**. One output gives three platforms:
- **web**: through `react-native-web`. This is what the phone frame shows.
- **Android and iOS**: through Expo Go while developing, and EAS Build for store builds. EAS can build for iOS without a Mac.

The Flutter output (`ViLang/`, `vi_ide/`) and `vi_bridge/` become legacy. The Vi syntax stays as it is.

### 1.2 What the IDE is built on

| Option | Verdict |
|---|---|
| **Fork VS Code (Code-OSS)** | No. |
| **Extend wibro (Tauri + Svelte) and add Monaco** | **Yes.** |
| A VS Code extension only | No: no branding, no product of our own. |

Why not a VS Code fork:
- **Legal: allowed, but with strings.** The repo is MIT, so we must keep Microsoft's copyright notice and the notices in `ThirdPartyNotices.txt`. We can't use the "Visual Studio Code" name or logo, or suggest Microsoft endorses us. We also **can't use the Microsoft extension store**. Its terms say extensions are "intended for use only with In-Scope Products" (Microsoft's own). So we'd need Open VSX instead, and Microsoft's own extensions (C# debugger, Remote, etc.) wouldn't work.
- **Practical: too heavy for what we need.** It's millions of lines, an Electron app of about 150 MB, and builds that take tens of minutes on Windows. VS Code ships a new release every month, and we'd have to merge each one into our fork. Most of the work would be *removing* things. The phone preview would still be a custom webview panel.

"Mix the two" option: **Monaco**, the editor at the heart of VS Code, is a separate MIT package. Putting it inside wibro's shell gives VS Code's editing feel (syntax colouring, multiple cursors, find and replace, minimap, error squiggles). The app stays around 10 MB, and the look is fully ours.

### 1.3 What we take from wibro

**Keep:**
- design tokens (`css/tokens.css`)
- frameless window with traffic-light buttons
- toolbar and tab bar styles
- collapsible right panel with an icon rail when collapsed
- keyframes and loaders
- the Tauri setup: window sizing and the Rust command pattern

**Drop:**
- the browser: address bar, tabs as web pages, star-field home
- Screen Wizard and the `ask_claude` command
- the `run_terminal` command, which runs any shell command and is too broad
- all of `app/reference/`. Note: it contains a `.token` file and Supabase project refs, and none of it should ship.

**Rebuild:**
- the custom cursor: **dropped** (decided 2026-12-01). Use the normal system cursor everywhere.
- the `@cladior/ui` alias, which points at a missing `packages/ui`.

---

## 2. How the live preview works

```
 ┌──────────── Vi Studio (Tauri window) ─────────────────────────────┐
 │ files │  Monaco editor (main.vi)  │   phone frame                 │
 │       │                           │   ┌──────────┐                │
 │       │   type ──► vi compiler ───┼──►│ <iframe> │◄─ localhost:8081│
 │       │   (TS, in the frontend)   │   │ Expo web │   (Metro)       │
 │       │        │ TSX files        │   └──────────┘  [QR] [device ▾]│
 │       │        ▼                  │                                │
 │       │  Rust: write files ──► <project>/.vi/expo/  ◄── expo start │
 └────────────────────────────────────────────────────────────────────┘
                                         phone (Expo Go) ◄── exp://LAN-IP:8081
```

1. **Compile on each keystroke**, debounced at about 300 ms, inside the frontend. Errors show straight away as red squiggles in Monaco. If the code has errors, the preview keeps showing the last good build.
2. **Rust writes the generated TSX** into a hidden Expo project per Vi project (`<project>/.vi/expo/`). That project is created from a pinned template the first time.
3. **Rust runs `npx expo start`** as a managed child process and pipes its logs into the IDE console. Metro's Fast Refresh picks up file changes, so the preview updates without a full reload and keeps app state.
4. **The phone frame is an `<iframe>`** pointing at Metro's web URL, not a separate native webview like wibro uses. A native webview always sits *on top* of the page, so CSS can't round its corners, place a notch over it, or scale it. An iframe can be:
   - clipped to the screen's rounded corners
   - scaled with `transform` to fit any device size
   - given a status bar and home indicator drawn by us
   - swapped between device skins (small phone, large phone, tablet), rotated and reloaded
5. **QR code**: the IDE turns Expo's `exp://<LAN-IP>:8081` URL into a QR code. The phone scans it with Expo Go and must be on the same Wi-Fi. A "tunnel" toggle (`expo start --tunnel`) covers networks where that doesn't work.

What the user needs installed: **Node.js** (Expo runs on it). On first run the IDE checks for it and explains how to get it. Bundling Node can come later.

---

## 3. Folder layout

```
vi/
  compiler/        TypeScript package: lexer, parser, AST, React Native codegen, `vi` CLI
    src/  tests/  fixtures/          (fixtures = Vi examples + expected TSX)
  studio/          The IDE (Tauri 2 + SvelteKit + Monaco), started from wibro/app
    src/           Svelte UI
    src-tauri/     Rust: project files, Expo process, settings
    expo-template/ the pinned Expo project each Vi project gets
  docs/            Language docs (one set, React Native edition) + studio/
  legacy/          ViLang/, vi_ide/, vi_bridge/ moved here, untouched
  wibro/           reference only; delete once studio has taken what it needs
```

The compiler is its own package. That way the IDE, a future `vi` command-line tool and the tests all share the same code.

---

## 4. Phases

Each phase ends in something you can run and check.

**Phase 0: Setup and spike (small)**
- `git init` the vi folder, with a `.gitignore` for `node_modules`, `target`, `.vi/`, `dist`.
- Move the old code into `legacy/`.
- Spike: confirm an Expo SDK version that Expo Go currently supports, that Metro's web output loads inside an iframe in Tauri on Windows (WebView2), and that a QR code opens on a phone.
- Done when: a hand-written Expo app shows inside a plain iframe in a bare Tauri window, and on a phone.

**Phase 1: Compiler core**
- Port the lexer and parser from `legacy/vi_ide/*.dart` to TypeScript. The Dart version is the newest and uses `:` syntax.
- New React Native code generator, starting with the core features:
  - containers → `View`
  - `text_content` → `Text`
  - buttons → `Pressable`
  - variables → `useState`
  - functions and `{var}` placeholders inside text
  - `children`, colours, sizes (`max`, %)
  - alignment → flexbox
- Done when: the counter, to-do and tic-tac-toe examples from `docs/` compile, match their expected output files, and run in Expo web.

**Phase 2: Studio shell**
- New `studio/` app built from wibro's design: chrome, tokens, panels.
- Layout: file tree | editor | phone frame, with a console at the bottom that can be resized.
- Open and save a project folder; recent projects.
- Done when: the app opens, looks like ours, and edits and saves `.vi` files (in a plain textarea at this point).

**Phase 3: Editor**
- Monaco with Vi syntax colouring (converted from the old VS Code extension's grammar), compiler errors as squiggles, and autocomplete for attribute names from `attributes.md`.
- Done when: typing Vi feels like VS Code, with errors shown as you type.

**Phase 4: Live preview**
- Rust: create the Expo project from the template, start and stop `expo start`, write the generated files, stream logs.
- Phone frame: skins, scaling, rotation, reload; "last good build" shown while there are errors.
- Done when: editing `main.vi` updates the phone frame within about a second.

**Phase 5: On-device**
- QR panel, LAN/tunnel toggle, connection status.
- Done when: scanning the QR opens the app in Expo Go and it live-updates.

**Phase 6: Polish and package**
- First-run check for Node, settings, the "export Expo project" button, a Windows installer (Tauri bundle).
- Later: EAS build buttons, more attributes, a `vi` command-line tool.

---

## 5. Risks

| Risk | Mitigation |
|---|---|
| Expo Go only supports recent Expo versions | Pin the template's Expo version and include a one-click template upgrade |
| Some Vi attributes assume full CSS | Map each one to its React Native equivalent and document any that don't fit |
| The first `npm install` for each project is slow | Share one cached template between projects |
| The phone and PC can't reach each other on some networks | Tunnel mode |
| Metro uses port 8081 and it's taken | Pick a free port and pass it to Expo |

## 6. Open questions for you
1. Product name: "Vi Studio"? The old docs used that name.
2. Custom cursor: drop it, keep it only on the window chrome, or keep it everywhere?
3. Is it OK to move `ViLang/`, `vi_ide/` and `vi_bridge/` into `legacy/`?
4. Is it OK to `git init` the vi folder?
