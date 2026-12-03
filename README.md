# Vi

**Vi should become the fastest and clearest way to build polished React Native app interfaces,
while still giving developers access to the entire React Native ecosystem.**

And it is built for the everyday student. You don't need a powerful computer, a paid tool or years
of experience to make an app: Vi Studio runs on the desktop, in any web browser, and on your phone,
and every one of them builds real apps. Write a few lines of Vi on a phone in a classroom and the
app runs right there.

<p align="center">
  <img src="docs/media/live-edit.webp" alt="Changing the title in Vi Studio and the app updating at once" width="760">
</p>

A `.vi` file says what the screen looks like and what it does, in words close to how you'd describe
it. Vi compiles it to a **React Native (Expo)** app for Android, iOS and the web. Nothing is hidden:
the output is ordinary React Native, and when you need something Vi doesn't have, a `.tsx` file in
your project joins the app and any React Native package is one import away.

```vi
count = 0

main home:
  color: white
  arrange: center
  space_between: 16
  children:
    big_number
    plus_button

  big_number:
    text: "{count}"
    text_style: 72, bold, purple

  plus_button:
    size: 20
    color: purple
    shape: circle
    arrange: center
    on_tap: count = count + 1
    children:
      plus_icon

    plus_icon:
      icon: plus
      color: white
```

## Vi Studio

Vi Studio is where you write Vi. Code on the left, your app running live in a phone on the right.

- **It updates as you type.** No build step, no reload button.
- **Inspect** anything on the phone to jump to its code. Its spaces are drawn in colour: the space
  inside in green, around in orange, between children in purple.
- **Move** things by dragging them on the phone; the code follows.
- **Scan a QR code** to open the app on your own phone in Expo Go.
- **Store builds** for Google Play and the App Store in Expo's cloud, and a local **Assistant** (Ctrl+I).
- **36 lessons** built in, from your first screen to timers, sound, screens and store builds.

<p align="center">
  <img src="docs/media/trip-buddy-tour.webp" alt="Trip Buddy, an example app written in Vi: trips, money, journal and a game" width="300">
  &nbsp;&nbsp;
  <img src="docs/media/inspector.webp" alt="Inspect draws a container's spaces in colour" width="300">
</p>

## Use it in a browser or on your phone

**[victor-folorunso.github.io/vi-studio](https://victor-folorunso.github.io/vi-studio/)** runs Vi Studio in
any browser, phones included, with nothing to install: open it on your phone and build an app
right there. Projects are saved in that browser; download
one (File → Download Project) to keep a copy or to open it in the desktop app. The terminal, Git,
store builds and the Assistant need the desktop app. See `docs/studio/WEB.md`.

## Download

Get the Windows installer from the **[latest release](https://github.com/victor-folorunso/vi-studio/releases/latest)**:
`Vi Studio_<version>_x64-setup.exe` (or the `.msi`). Install it and open a folder; Studio sets up
everything else it needs (Node.js for the preview, Git for Source Control) the first time, after asking.

The installer isn't code-signed yet, so Windows may show **"Windows protected your PC"**. Click
**More info → Run anyway**. A few antivirus engines also flag new unsigned installers by guesswork.
All the code that goes into the installer is in this repository, so you can read it or build it yourself.

## Examples

New Project starts from an example, and the welcome page shows them all: Counter, To-do,
Tic-tac-toe, the game Comet Glide, and **Trip Buddy**, a big travel app (tabs, a map, live weather
and exchange rates, themes, three languages and a game) that uses most of the language. Each is
split into files the way the lessons teach:

```
config.vi      app name, version, icon, splash screen
main.vi        the main screen
theme.vi       colours
tasks.vi       the data and the functions that change it
components/    one file per piece of the screen
```

Every file in `src/` sees the others, so nothing needs importing.

## Folders

| Folder | What it is |
|---|---|
| `compiler/` | Vi → React Native compiler (TypeScript) |
| `runtime/` | The small library generated apps use (`./vi/runtime`) |
| `preview-template/` | The Expo app Studio uses to run the live preview |
| `studio/` | Vi Studio (Tauri 2 + SvelteKit + Monaco), also built as the website (`studio/src/lib/web`, `studio/player`) |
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
cd studio && npm run build:player  # the website's preview player (needs npm ci in preview-template)
cd studio && npm run dev:web       # the website at localhost:1420/vi-studio/
cd studio && npm run build:web     # the website into studio/build-web (GitHub Actions publishes it)
node docs/tools/build-examples.mjs # examples.md from templates/
node docs/tools/build-learn.mjs    # docs/learn from docs/language
```
