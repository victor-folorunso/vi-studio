# Using Vi Studio

What you can do in Vi Studio besides typing code. The Learn lessons take these sections by heading.

## Projects and templates

A Vi project is a folder. Its code lives in **src/**: the app starts in **src/main.vi**, and
every file in `src/` sees every other file's names (no imports). Pictures and sounds go in **assets/**.

- **File → New Project…** asks for a name, a place and a template, then creates the folder
  and opens it.
- Opened an **empty folder**? The Explorer shows **Create blank project**. One click writes a
  small app into the folder and opens src/main.vi. Under it, **or start from a template…** offers
  the other templates. (A folder that already has .vi files is left alone.)

The templates are small, finished apps you can learn from and change:

| Template | What it is |
|---|---|
| Blank | One welcome card: src/main.vi and src/config.vi, nothing else. |
| Counter | A tally with a goal, a progress bar and round buttons. |
| To-do | Tasks you add, tick off and delete, with an empty state. |
| Tic-tac-toe | Two players, a 3×3 board and a running score. |
| Comet Glide | A tap-to-fly arcade game: steer a comet through gates of light. |
| Trip Buddy | A big travel app that shows off most of Vi: five tabs, a trip screen, popups and a side menu, live weather and exchange rates, a map, a budget slider, a photo journal, three themes, three languages, Pro purchase, a PIN lock, a jumping game and a chart written in JavaScript. |

Every template is laid out the same way, so you always know where to look:

```
README.md
assets/           icon.png and splash.png (and your pictures and sounds)
src/
  main.vi         the main screen: puts the pieces together
  config.vi       app name, version, icon, splash screen
  theme.vi        the colours
  tasks.vi        the data and the functions that change it (game.vi, world.vi … in others)
  components/     one file per piece of the screen
```

The lesson **Files and projects** explains how the files see each other.

## Inspect: from the phone to the code

Turn on **Inspect** with the target icon in the preview's header. Then:

- **Hover** the phone: the container under the pointer gets an outline and its name.
- **Click** it: its code opens in the editor, with the container selected.
- Some containers are drawn several times, like each row of a list made with `repeat`.
  Studio then says it is **one container shown N times**: editing its code changes every copy.
  **Show where it's created** jumps to the place that makes the copies.

Turn Inspect off again with the same icon, and the phone works normally.

## Move mode

Next to Inspect is **Move**. With it on:

- **Hover** to pick a container.
- **Press and drag** it to its new place: before or after another container, or inside one.
  A line or a highlight shows where it will land.
- Let go, and Studio changes the `children:` lists in your code to match. There are no
  coordinates: the container simply moves to another place in the list.
- **Ctrl+Z** puts it back.

## The Layout menu

While inspecting, **right-click** a container to open the Layout menu next to the pointer. It writes the
attributes for you:

- **Open code** jumps to the container; **Where it's used** jumps to the `children` list that shows it.

- **Children sit**: a 3 × 3 grid for the spot in `arrange` (where its children sit).
  **Sits in parent**: the same for `place` (pinned to a spot of its parent). Click a square:
  top-left, centre, bottom-right…; click it again to clear it.
- **Direction**: children in a row or a column (`arrange: row` / `column`).
- **Gap, padding and margin**: `space_between`, `space_inside` and `space_around`, picked from a
  fixed scale, so spacing stays even across the app.

## Move out and Move in

Right-click a container's name in the editor, or press **Ctrl+.** on it:

- **Move 'x' out** turns a container written inside `children:` into its own block, right after the
  one it was in, and leaves its name in the list. Do this when a second place needs it.
- **Nest 'x' inside 'y'** (Move in) does the reverse for a container that only one parent shows.
- **Move 'x' to …vi** puts it in a file of its own in `src/`, named after the container that uses it.

The code changes as you click, and the phone follows.

## Build for Android and iOS

When the app is ready for a real phone or a store, use **Run → Build for Android / iOS…**:

1. Choose **Android**, **iOS** or **Both**.
2. Choose **Publish to the store** (an .aab for Google Play, an .ipa for the App Store) or
   **Test on my phone** (an .apk you install straight on an Android phone, or an iOS build for
   your registered iPhones).
3. A terminal opens and the build runs in **Expo's cloud**. Sign in with a free Expo account
   when asked. Store builds for iOS also need an Apple Developer account. When it is done, the
   download link shows in the terminal and on expo.dev.

Studio reads the app's details from `config:` (in src/config.vi):

- `name:` and `icon:` and the `splash:` block, as usual.
- `id:` the store id, like `com.yourname.tasks`. Made from the app name when missing, but set it
  before your first store build and **never change it after publishing**.
- `version:` like `"1.2.0"`. Build numbers are counted up automatically.

If something in the config is wrong (an id without dots, a version like "one"), Studio says what to fix first.

## The Assistant

The **Assistant** is an AI helper that runs on your own computer. Open it with the
**sparkle icon** or **Ctrl+I**.

- The first time, pick a model and download it. Studio suggests one that fits your computer.
- Ask in plain words: "make the header purple", "add a delete button to each task", "why is
  this red?". It reads your project to answer.
- When it wants to change code, it shows the change as a **diff**. **Apply** it or **Reject** it;
  nothing changes until you say so.
- Everything stays on your PC: your code and your questions never leave it.

## Source Control (Git)

Git keeps a history of your project: every **commit** is a saved snapshot you can look back at,
and GitHub keeps a copy online. Open **Source Control** with the branch icon just above the
Assistant's sparkle, or **Ctrl+Shift+G**. A blue number on the icon counts the files you changed.

**Start**

- **Initialize Repository** turns the project folder into a Git repository. Studio also writes a
  `.gitignore`, so generated files (`.vi/`, `node_modules/`) stay out of the history.
- No Git on this PC? The view offers **Download Git** (about 50 MB, into Vi Studio's own folder;
  nothing else on your PC changes). On a Mac it shows the one command that installs it.

**Changes and commits**

- **Changes** lists every file you changed since the last commit: **M** changed, **A** added,
  **D** deleted, **U** new and not tracked yet. Click one to see a side-by-side **diff**: old on
  the left, new on the right.
- **+** stages a file (puts it in the next commit); **−** takes it back out. **Stage All** stages everything.
- Type a message that says what you did ("Add a delete button to tasks") and press **Commit**
  (or **Ctrl+Enter**). With nothing staged, Studio offers to commit every change.
- The first time, Studio asks for your name and email. They are written into each commit.
- **Discard** throws a change away and goes back to the last commit. Studio always asks first,
  and new files go to the Recycle Bin, not straight into oblivion.

**GitHub**

- **Publish to GitHub** opens github.com in your browser with a new repository already named
  after your project. Create it, copy its address, paste it into Studio, and Studio pushes your
  commits. The first push asks you to sign in to GitHub in a browser window.
- After that, **Sync** sends your new commits up and brings other people's down. The numbers
  next to it show how many commits are waiting each way.
- The branch name sits in the status bar. Click it to switch to another branch or create one.

**Recent Commits** at the bottom of the view lists the last 30 snapshots.
