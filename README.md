# Vi (2027)

Vi is a small language for building app screens. A `.vi` file compiles to a
**React Native (Expo)** app that runs on Android, iOS and the web.

**Vi Studio** is its desktop IDE. You write Vi on the left and see the app live in a phone
frame on the right. Scanning a QR code opens it on your phone in Expo Go. Click anything on the
phone (Inspect) to jump to its code, drag it somewhere else (Move), build for the stores in
Expo's cloud, and ask the local Assistant (Ctrl+I) for help.

## Download

Get the Windows installer from the **[latest release](https://github.com/victor-folorunso/vi-studio/releases/latest)**:
`Vi Studio_<version>_x64-setup.exe` (or the `.msi`). Install it and open a folder; Studio sets up
everything else it needs (Node.js for the preview, Git for Source Control) the first time, after asking.

The installer isn't code-signed yet, so Windows may show **"Windows protected your PC"**. Click
**More info → Run anyway**. A few antivirus engines also flag new unsigned installers by guesswork.
All the code that goes into the installer is in this repository, so you can read it or build it yourself.

## Templates

New projects start from a template (Blank, Counter, To-do, Tic-tac-toe, and the game Comet
Glide), already split into files the way the lessons teach:

```
main.vi        the main screen: imports the rest
config.vi      app name, version, icon, splash screen
theme.vi       colours
tasks.vi       the data and the functions that change it
components/    one file per piece of the screen
```

```vi
count = 0

increment():
  count = count + 1

main app:
  width: max
  height: max
  children: [display, btn]

display:
  text_content: "Count: {count}"
  text_font_size: 32

btn:
  type: button
  text_content: "+"
  on_click: increment()
```

## Folders

| Folder | What it is |
|---|---|
| `compiler/` | Vi → React Native compiler (TypeScript) |
| `runtime/` | The small library generated apps use (`./vi/runtime`) |
| `preview-template/` | The Expo app Studio uses to run the live preview |
| `studio/` | Vi Studio (Tauri 2 + SvelteKit + Monaco) |
| `templates/` | The project templates New Project copies (bundled with Studio) |
| `docs/` | `ARCHITECTURE.md` (how the parts fit), `PLAN.md`, `language/` (language reference), `learn/` (the in-app lessons, built by `docs/tools/build-learn.mjs`) |

## Building from source

Node.js 22+ (Expo runs on it). Building Studio also needs Rust and the MSVC build tools:
`cd studio && npm install && npx tauri build` writes the installers to
`studio/src-tauri/target/release/bundle/`.

## Commands

```bash
cd compiler && npx vitest run      # compiler tests
cd runtime && npx vitest run       # runtime tests
cd studio && npm run tauri dev     # run Vi Studio
node docs/tools/build-examples.mjs # examples.md from templates/
node docs/tools/build-learn.mjs    # docs/learn from docs/language
```
