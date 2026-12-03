# Vi redesign: decisions log

The language review the owner and Claude did piece by piece in December 2026. The goal: Vi reads like a
near-English description of what is on the screen. **Nothing here is built yet.** This file is the
source of truth until the changes land; then the language docs replace it.

Status words: **Locked** = decided. **Open** = still being discussed. **To do** = agreed, not a language rule.

---

## Build order (Locked)

| Phase | What | Status |
|---|---|---|
| 0 | Quick fixes: single backslashes, asset autocomplete, accept with Enter (items 1, 2, 4 below) | **Done 2 Dec 2026** (in the code, not in an installer yet) |
| 1 | New grammar: inline children, `#` comments, event blocks, `@assets`, no local imports, local names, `repeat:` | **Done 2 Dec 2026** (in the code, not in an installer yet) |
| 2 | New attributes (with old names as aliases) | **Done 2 Dec 2026** (in the code, not in an installer yet) |
| 3 | New features: shadow, see_through, flip, tilt, animate, transitions, on_change / on_submit, play loop, list helpers, phone / tablet / desktop | **Done 2 Dec 2026** (in the code, not in an installer yet) |
| 4 | Moving over: converter, `src/`, templates | **Done 2 Dec 2026** (in the code, not in an installer yet) |
| 5 | Studio and docs: Layout menu, Move, formatter groups, quick fixes, errors, new docs, lessons, cheat sheet, Try it, example checks | **Done 2 Dec 2026** (in the code, not in an installer yet) |
| 6 | Old language removed: no aliases for old names, no rename warnings, no converter or Update Project, `!` is an error (write `not`), only `@` asset paths, an import of a project file is an error | **Done 3 Dec 2026** (in the code, not in an installer yet) |
| 7 | Pieces 17–32: the phone, saved data, the web and the cloud, games, popups, pages, dates, text helpers, forms, sharing, maps, purchases and ads, themes, accessibility, languages, JavaScript | **Done 3 Dec 2026** (in the code, not in an installer yet) |

Each phase gets tests and an entry in `docs/studio/UNBUILT.md`; the installer is rebuilt only when the owner asks.

## Bugs and editor work (agreed, not built)

1. **Double backslashes in asset paths.** Autocomplete inserts `\\assets\\` (escaping mistake in
   `compiler/src/service/completions.ts`), and the docs and hover text show it doubled in 17 places.
   The correct form is one each: `\assets\logo.png`.
2. **Asset autocomplete.** After `\`, list the files in `assets/` (image preview for pictures; only sound
   files for `play()` / `audio_content`).
3. **Images.** Fixed by `image: path, fit | fill` (piece 5). `fit` (whole picture) is the default.
4. **Accept suggestions with Enter.** The setting already exists (Settings → Editor → Accept suggestion
   on Enter, default Off). Change the default to Enter ("Smart": accept only when it changes the text),
   keep Tab working, and ask once the first time a suggestion list opens: Enter / Tab / Both.
5. **Formatter orders attributes by group**, alphabetically inside a group:
   what it is → size → look → text → layout → children → events.
6. **Quick fixes:** an unknown name offers "Create container `x`" (and can create the file).
7. **Plain-language errors with a fix button** for the five most common mistakes.
8. **Converter:** one click updates an old project to the new syntax. Old names work as aliases for a while. *(Removed 3 Dec 2026 with the aliases: the owner is the only user, so old projects are updated by hand.)*
9. **Docs:** include the interactive `arrange` demo (direction + spot → shows the line and the
   justify/align it replaces) in the arrange lesson.
10. **New projects put `.vi` files in `src/`** (next to `assets/`), so the root holds only the README,
    config files and folders. `src/main.vi` is the entry. Asset paths still start at the project root
    (written `@logo.png`, piece 10). *(Locked in piece 10.)*

---

## Piece 1: containers and children (Locked)

- Children can be written **inline** under `children:` using indentation: no brackets, no commas.
  A new `name:` starts the next child. A bare name uses a container defined elsewhere.
- **Every container keeps a name.** No unnamed containers. Reuse follows piece 12: a container written
  inside another is reached from outside as `parent.name` (or Move out to make it top-level).
- Studio: right-click → **Move out** (inline → own block) and **Move in** (the reverse).

```vi
main app:
  size: max
  children:
    display:
      text: "Count: {count}"
      text_style: 32
    btn:
      button: "+"
      on_tap: count = count + 1
    footer
```

## Piece 2: size and spacing (Locked)

**"Boxes stretch with the screen; text and gaps stay the same."**

- `size: w, h` replaces `width` / `height`. One number = a square (`size: 30`).
- Size numbers are **relative**: out of 100 of the parent. Width against the parent's width, height against
  the parent's **height** (today both use the width; that caused the squashed image).
  `size: 30` (square) uses the parent's width for both sides. `max` = fill, `auto` = fit the content.
- Text size, icon size, spacing and outlines are **fixed** points (density-independent).
- Spacing words (replace padding / margin / children_padding / children_padding_color):

| Word | Means | Replaces |
|---|---|---|
| `space_inside: 8` | room between the edge and the content | `self_padding_*` |
| `space_between: 12` | room between children | `children_padding` |
| `space_around: 4` | room outside the container | `margin` |
| `outline: 2, black` | a line around the edge | `children_padding_*` + `children_padding_color` |

- **Sides (Locked in piece 15):** a plain number = all sides; side words before a number set just those
  sides, any combination: `space_inside: 16, top 32`, `space_inside: left right 20, top bottom 8`,
  `space_around: bottom 12`, `outline: bottom 1, grey`. Same words as `arrange` / `place`. No lists.
- **Outline takes no room (Locked in piece 15):** it sits on the edge; the box keeps its size and the
  content keeps its `space_inside`, so adding or removing an outline never shifts anything.

## Piece 3: arrange and place (Locked)

- `arrange:` replaces `children_direction` + `align_children`. Direction, spot and spread, any order, all
  optional: `arrange: row, center`, `arrange: column, bottom right`, `arrange: row, spread`.
  Spot words: `top bottom left right center` and pairs. `spread` = space-between, `even` = space-evenly.
  Vi works out justify vs align from the direction. Default: column, top left.
- `arrange: …, scroll` makes it scroll (piece 6).
- `place:` replaces `position` + `align_self`: `place: bottom right` pins the container to that corner of
  its parent, floating above the others; `place: 10, 80` puts it at a spot (out of 100). `align_self` goes.

## Piece 4: text (Locked)

- `text: "…"` replaces `text_content`.
- `text_style:` replaces `text_font`, `text_font_size`, `text_color`, `text_content_style`,
  `text_content_font`. Parts in any order, all optional: a number = size, `bold` / `italic`, a colour,
  a quoted font name. `text_style: 28, bold, white`.
- Text style is inherited by children. Text lines up with `arrange` (no text-align attribute).

## Piece 5: colour, shape and images (Locked)

- `color` stays (background).
- `shape: square | rounded | circle` (`sqircle` → `rounded`; `cube` removed).
- `image: path, fit | fill, blurred` replaces `background_image` + `background_image_blur`. `fit` is the default.
- `visible: false` replaces `visibility`.
- **New:** `shadow: true` (soft drop shadow) and `see_through: 50` (transparency).
- **New (piece 11):** `flip: 180` and `tilt: 20` (3D rotation of flat containers, for card flips).
- **Future idea:** a `scene:` container for real 3D (models from `@models/x.glb`, camera, lights, via
  three.js on Expo). Big; after the redesign is built.

## Piece 6: kinds of container (Locked)

`type` is removed. The attribute names the kind and holds its main value:

```vi
save:    button: "Save"
name:    input: "Your name"        # the hint while empty; read it as name.text
find:    search: "Search songs"
heart:   icon: heart               # size and colour come from text_style
help:    link: "https://…"         # opens the page when tapped
list:    arrange: column, scroll   # replaces type: scroller and scrollable
```

## Piece 7: events (Locked)

- `event_listeners: [...]` removed; handlers sit directly on the container.
- `on_tap` (was `on_click`, kept as alias), `on_hold` (was `on_long_press`), `on_touch` stays.
- `on_swipe:` block with `left / right / up / down` replaces the four `on_swipe_*`.
- `on_hit:` replaces `on_collide`, one `a, b: action` per line.
- Several actions: one per indented line (no `[a(), b()]`). Short actions inline: `on_tap: count = count + 1`.
- **New:** `on_change` (as the person types) and `on_submit` (Enter / Done) for inputs.

```vi
card:
  on_tap: open()
  on_hold: delete()
  on_swipe:
    left: next()
    right: back()
  on_hit:
    ball, wall: bounce()
    ball, goal:
      score()
      play(\assets\cheer.mp3)
```

## Piece 8: variables, functions and logic (Locked)

Variables, objects, lists, functions, `if / else`, `for`, `while` stay as they are. Changes:

| Today | New |
|---|---|
| `<# note #>` for one line | `# note` to end of line; `<# … #>` stays for blocks |
| `random(number in range(1, 100))` | `random(1, 100)` |
| `wait_sec(3)` | `wait(3)` |
| `length(items)` | `items.count` |
| `!done` | `not done` |
| key lists `[font: bold, size: 16]` | removed; use `{ }` |

New list helpers: `items.first`, `items.last`, `items.has(x)`, `items.clear()`.

## Piece 9: files and imports (Locked)

- **No imports between files of the same project.** Every name is visible in every file; a name may be
  defined in only one file (already a rule; a clash is an error naming both files). Hover / Go to
  Definition shows where a name lives.
- **The local import code is removed** (compiler, service, Studio's import-rewrite on rename), keeping only
  **remote imports**: `from "https://…/x.vi" import a`.
- `main home:` in `main.vi` stays the entry.
- Research (2 Dec 2026): Swift (files in one module share `internal` names with no import) and Go (files in
  one package share one scope) work this way; imports are only for code from outside the unit. The cost is
  that a file doesn't list its dependencies (harder to read on GitHub without an editor); explicit
  imports also protect against clashes when an outside package adds a name, which is why remote code
  keeps explicit imports.

## Piece 10: config, assets and sound (Locked)

- **Config:** one `config:` block, in `src/config.vi` (no import; a second `config:` anywhere is an error, so
  the merge / "first wins" rules go). `app_name` → `name`; `id`, `version`, `icon` stay. Splash uses the
  common words: `text`, `image`, `logo`, `color`, `seconds` (was `duration`).
- **Screen sizes built in:** `phone`, `tablet`, `desktop` work in `if` with no setup; `screens:` in config
  only overrides the sizes.
- **Assets:** `@name` means "from the assets folder": `image: @cat.png`, `play(@sounds/jump.mp3)`.
  Replaces `\assets\…`. Typing `@` opens the asset list. Web addresses stay quoted strings.
- **Media:** `audio:` and `video:` replace `audio_content` / `video_content`. `play(@x.mp3)` stays.
  New: `play(@music.mp3, loop)` and `stop_sounds()`.
- **`src/` folder (Locked):** new projects are `README.md`, `assets/`, `src/` (`src/main.vi` is the entry,
  plus `config.vi`, `components/`, …).

## Piece 11: repeating things (Locked)

- `repeat: task in tasks` makes one copy per item (named like a `for` loop) and follows the data as it changes.
- `repeat: 3, 3` (columns, rows) or `repeat: 5`. Replaces `repeat_by`.
- `index`, and `x` / `y` in grids, replace `repeat_by.index`.
- Reach a copy with `cell.at(1, 1)` or `task_row.at(4)` (replaces `board.children.X1Y1`).
- 3D `repeat_by: 3, 3, 2` removed (a flat screen can't show depth; it never worked).

## Piece 12: reaching other containers (Locked)

- **Inside names are local** (today's rule kept): a container written inside another belongs to it; its
  parent and siblings use the plain name, everyone else uses `parent.name` (e.g. `form.name_box.text`).
  Top-level containers are global. So different cards can each have their own `title`.
- This corrects piece 1's first wording ("reusable anywhere by its name").
- `id:` and `.id(...)` are removed; dotted paths and `.at()` (piece 11) cover them.

## Piece 13: screens, changes and motion (Locked)

- Stay: `go_to(x)`, `go_back()`, `wait(2)`, `every(seconds, action)`, `stop(timer)`.
- Changing containers from a function: **dot for one change** (`score_label.color = red`), **block for
  several** (`game_over:` + indented attributes). Both exist today; docs teach them this way.
- Passing data to a screen: `go_to(task_details(task))` with a parameterised screen `task_details(task):`
  (docs only).
- **New:** `animate: 0.3`: changes to size, place, colour, see_through, flip, tilt glide over that many seconds.
- **New:** screen transitions: `go_to(settings, slide | fade | none)`; default is the platform slide.

## Piece 16: Studio and moving over (Locked)

- Layout menu, Move mode: write `arrange`, `place`, `space_*`, `size`.
- Autocomplete, hover, errors come from the new vocabulary; old names get a "renamed to …" one-click fix.
- Templates rewritten in the new style, in `src/`. Learn lessons rebuilt from the new docs. The Assistant
  reads the new cheat sheet.
- Opening an old project asks "This project uses the old Vi. Update it?" The converter renames attributes,
  moves files into `src/`, removes local imports, rewrites asset paths to `@`; it commits a Git snapshot
  first when the project uses Git. Old names work as aliases (with a warning) for one version, then become
  errors with a fix button.

## Piece 14: the docs (Locked)

1. **Remove wrong or misleading claims:** comments "help the compiler" (they don't), "Everything is
   possible / context determines behavior", "invisible containers are removed from memory", "explicit is
   better than implicit, be verbose", and the vague error categories (replace with the real errors + fixes).
2. **Reorganise** `wiki.md` / `more.md` / `attributes.md` into: a five-minute **tour**, the **lessons**
   (Learn path), a **reference** generated from the vocabulary that drives autocomplete (so they can't
   disagree), and a one-page **cheat sheet** (also what the AI Assistant reads).
3. **Every example works:** an automatic check compiles every doc example; each has a **Try it** button
   that opens it in the preview; interactive demos (like `arrange`) where they help.

## Piece 17: device features — the camera (Locked 3 Dec 2026, built 3 Dec 2026, not in an installer yet)

Planned next, in this order: device features (camera first), then saved data, then web APIs and Supabase.
For every device feature, Vi asks the person for permission on first use and writes the app-store
permission text into the app's manifest by itself; there is no permission code. Features that Expo Go
can't run (Bluetooth, NFC) say clearly that they need a phone build.

**A. The phone's own camera** (profile pictures, receipts, photos for a post):

```vi
avatar:
  image: @default_face.png
  size: 30
  shape: circle
  on_tap: avatar.image = take_photo()

gallery_button:
  button: "Choose from photos"
  on_tap: avatar.image = choose_photo()
```

- `take_photo()` opens the phone's camera full screen and gives back the photo; `choose_photo()` opens
  the photo gallery. Nothing is given back when the person cancels or says no to the permission.

**B. A live camera box inside the screen** (scanners, custom camera screens). It keeps what it captures
in attributes every container already has, so there is nothing new to declare:

```vi
viewfinder:
  camera: back
  size: max, 60

snap:
  button: "Snap"
  on_tap: take_photo(viewfinder)

scanner:
  camera: scan
  size: max, 60
  on_scan: visit(scanner.text)
```

- `camera: back | front | scan` makes the container a live camera (like `input:` makes an input).
- `take_photo(box)` freezes the box on the photo, which becomes its `image`; calling it again takes a new one.
- `camera: scan` reads QR codes and barcodes: each code read becomes the box's `text`, and `on_scan` runs.
- One word to learn: `take_photo()` without a box is A, with a box is B.

### Rules for all device features (Locked 3 Dec 2026)

- **Vi does nothing by default.** Vi is made to be customised, not plug-and-play: it never shows a
  message, panel or control the code didn't ask for. (The phone's own permission question is the
  operating system's, not Vi's; the manifest's permission text is still written automatically.)
- **A result lands in the attribute that would show it:** a photo in `image`, a video in `video`, a
  sound in `audio`, text in `text`.
- **Getting media: verb + what you get.** No box = the phone's own screen; a box = your own buttons.

  | | Photo | Video | Sound |
  |---|---|---|---|
  | Make a new one | `take_photo()` | `take_video()` | `record_sound()` |
  | Pick an existing one | `choose_photo()` | `choose_video()` | `choose_sound()` |

- **One word to stop anything:** `stop(timer)`, `stop(memo)`, `stop(sounds)`; `stop_sounds()` goes away.
- **Reading the phone is a function; live behaviour is an attribute:** `my_location()`, `battery()`
  (`.level` 0–100, `.charging`); `move: tilt | finger | arrows` (piece 20).
- **Events say what happened:** `on_scan` (a code was read), `on_receive` (a Bluetooth device sent
  something), `on_change` (an input's text changed). In each, the result is in the box's `text`.
- **Hover shows what Vi fills in.** When code fills an attribute (`take_photo(viewfinder)`,
  `record_sound(memo)`, `camera: scan`, `connect(lamp, …)`), hovering the box lists those attributes
  ("Filled in by Vi: image, the last photo, from take_photo(viewfinder) on line 12"); `box.` autocomplete
  lists them marked "filled by Vi"; reading one that nothing ever fills is a warning.
- **`empty` is Vi's one word for "no value" and "nothing in it", everywhere** (not only for devices).
  `x == empty` is true for no value, `""`, `[]` and `{}`; `0` and `false` are not empty. A function that
  gets nothing back gives `empty` (`if choose_photo() == empty:`), a variable can start or be set to it
  (`selected = empty`), a missing object key, `tasks.first` of an empty list and a function with no
  `return` are `empty`. Not `nothing` / `null` / `none` (two words, or programmer words) and not
  `is_empty` (can't be a value).
- **A refused permission:** the function gives back `empty`; Vi shows nothing by itself.

### The device features (Locked 3 Dec 2026, built 3 Dec 2026, not in an installer yet)

- **Location:** `my_location()` → `.city`, `.street`, `.country`, `.latitude`, `.longitude`. A map
  container is a later piece.
- **Battery:** `battery()` → `.level` (0–100), `.charging`.
- **Vibration:** `vibrate()`, or `vibrate(strong | success | error)`.
- **Notifications:** `notify(text)` now, `notify(text, seconds)` later (even with the app closed),
  `cancel_notifications()`. Notifications sent from a server come with the backend piece.
- **Shake and tilt:** `on_shake: …`; `move: tilt | finger | arrows` (piece 20) (tipping the phone, dragging,
  arrow keys). It does not stop at the edges by itself; `stay_inside: parent` asks for that.
- **Microphone:** `record_sound()` opens the phone's recorder and gives back the sound
  (`memo.audio = record_sound()`); `record_sound(memo)` records into a box with your own buttons, and
  `stop(memo)` ends it.
- **Bluetooth (needs a phone build, not Expo Go):** `connect(lamp, "ESP32-Lamp")` links a nearby device,
  found by name, to a box; `send(lamp, "on")` sends text; what the device sends back becomes `lamp.text`
  and `on_receive` runs. Services and characteristics are hidden for this common case; a deeper session
  can add them.
- **Sound and video (replaces the built-in players):** `audio:` and `video:` only hold the media
  (`video` shows its frames; there are no built-in controls). `play(…)`, `pause(…)`, `stop(…)` work on a
  box (`play(clip)`) or straight on a file for effects (`play(@coin.mp3)`). `loop: true` and
  `volume: 0–100` on the box, or `play(@music.mp3, loop)`. Any player is built from your own buttons.

## Piece 18: saved data (Locked 3 Dec 2026, built 3 Dec 2026, not in an installer yet)

- **Built-in names are reserved.** A function (or variable) can't take the name of a built-in function
  (`play`, `stop`, `reset`, `wait`, `random`…): that is an error, not a warning. The Counter template's
  `reset()` became `start_over()`.
- `saved best_score = 0` keeps a variable on the phone: loaded at launch, saved on every change.
  Everything else about the variable is unchanged. Variables without `saved` start fresh every launch.
- `secret token = empty` works the same, stored encrypted in the phone's keychain (logins, keys).
- `cloud tasks = []` (same shape, kept on the server) comes with the backend piece.
- `reset(best_score)` puts the starting value back and deletes the stored one.
- The starting value is only used when nothing is stored yet. For a fix after an update, `on_update`
  runs once, the first time a new `config.version` opens; the code decides what to change:
  `on_update: reset(coins)` replaces everyone's value, or `if coins < 0: coins = 100` fixes only the
  broken ones. Vi changes nothing by itself.
- `saved` is for settings, scores and small lists (up to a few thousand items); Vi warns when a saved
  value gets very large. Saved data stays on one phone; syncing is `cloud`.

## Piece 19: web APIs and the cloud (Locked 3 Dec 2026, built 3 Dec 2026, not in an installer yet)

**Any web API:**

```vi
weather = empty

load_weather():
  weather = load("https://api.example.com/weather?city=Lagos", 10)
  if weather == empty:
    status.text = last_error()
  else:
    status.text = "{weather.temp}°"

send_score():
  send("https://api.example.com/scores", { name: player, score: score })
```

- `load(url, seconds?, keys?)` gives back the data as Vi objects and lists, or `empty` when it fails or
  runs out of time. With no seconds it waits as long as the connection allows.
- `send(url, data, seconds?, keys?)` sends data; the same word as Bluetooth's `send(lamp, "on")`.
- Both wait for the answer by themselves, like `wait()`.
- `last_error()` says what went wrong: "No internet", "Timed out", "Not found (404)"…
- Keys an API needs go in an object: `load(url, 10, { key: "abc" })`.
- Nothing by default: no spinner, no error message; the code shows what it wants.

**The cloud (Supabase first; other services later through the same words):**

```vi
config:
  supabase:
    url: "https://abc.supabase.co"
    key: "your-public-anon-key"

cloud tasks = []

add_task():
  tasks.add({ text: task_input.text, done: false })

toggle(task):
  task.done = not task.done

remove_task(task):
  tasks.remove(task)
```

- `cloud tasks = []` is the `tasks` table, kept live: adding, changing and removing items writes to the
  table, and changes made elsewhere arrive by themselves. A table with another name:
  `cloud tasks from todo_items = []`.
- The rows are the ones the database lets this user see; "only my tasks" is set in Supabase's rules.
- `cloud` sits with `saved` and `secret`: the word says where the variable is kept; `config` says which
  service. Not `online` (reads oddly) and not `supabase` (would tie every app to one company).
- Accounts: `sign_in(email, password)`, `sign_up(email, password)`, `sign_out()`, `current_user()`
  (`empty` when signed out).
- Files: `url = upload(photo)` stores a photo, video or sound and gives back its web address.
- Only the public anon key belongs in the app; Vi refuses a service-role key.
- Notifications sent from the server are a later piece.

## Piece 20: game helpers (Locked 3 Dec 2026, built 3 Dec 2026, not in an installer yet)

No maths in ordinary games: say what should happen. Nothing moves, falls, lands or bounces unless the
code says so.

```vi
main game:
  on_key:
    space: jump(player)
    p: pause()
  children:
    player
    ground
    enemy
    bullet

player:
  move: arrows
  speed: 5
  gravity: normal
  stay_inside: parent

ground:
  solid: true

enemy:
  move: towards player
  speed: 2

bullet:
  repeat: b in bullets
  starts_at: player
  move: up
  speed: fast
  on_leave: bullets.remove(b)
```

- **`move:`** is the one word for all movement (it replaces piece 17's `moves_with:`):
  `arrows | tilt | finger` (the player steers), `left | right | up | down` (drifts by itself),
  `towards x | away from x` (chases or flees). `speed: slow | normal | fast | number`. Change it while
  playing (`enemy.move = away from player`); `stop(enemy)` stops it.
- **`gravity: light | normal | strong`** makes a container fall until it lands on something
  **`solid: true`**. `jump(player)` / `jump(player, high)`. **`bounces: true`** bounces off solid things
  instead of stopping.
- **`stay_inside: parent`** (or another container) keeps it in. **`on_leave`** runs when it leaves its
  parent. **`starts_at: player`** places each new copy where that container is; spawning stays
  `bullets.add({})`.
- **`on_key:`** block, one key per line, the same shape as `on_swipe:`.
- **Time:** `every(seconds, action)` (exists) and `after(seconds, action)` (once, later).
- **Pause:** `pause()` with no box pauses the whole game (timers, movement, sounds); `play()` with no box
  carries on. With a box they pause and play that one (`pause(clip)`, `play(clip)`): no box = everything.
- **Animation:** `frames: @run1.png, @run2.png, @run3.png` and `frame_time: 0.1` (seconds per picture).
  Not more pictures in `image:`, whose commas already hold options (`image: @cat.png, fill`).
- **Effects:** `shake(screen, 0.3)` (seconds), `flash(player, red)`.
- **Left out on purpose:** distance and angle maths; `move: towards …` and `on_hit` cover the common cases.

## Piece 21: popups, sheets and menus (Locked 3 Dec 2026, built 3 Dec 2026, not in an installer yet)

No new "popup" concept: a popup is a container, shown and hidden with `visible` (no `show()` / `hide()`:
one way to do one thing). The dimmed background, closing on a tap outside, and what back does are all
written by the code; Vi adds none of them.

```vi
main inbox:
  on_back: delete_popup.visible = false
  children:
    message_list
    delete_popup

delete_popup:
  visible: false
  layer: top
  place: center
  size: max, max
  color: black
  see_through: 50
  appear: fade
  on_tap: delete_popup.visible = false
  children:
    card:
      size: 80, auto
      color: white
      shape: rounded
      space_inside: 20
      children:
        question:
          text: "Delete this message?"
        yes:
          button: "Delete"
          on_tap: delete_message()
```

- **`layer: top`** draws the container above the whole screen, wherever it is written; without it, it
  stays inside its parent.
- **`appear: fade | slide_up | slide_down | slide_left | slide_right | grow | none`**: how it comes in
  and goes out when `visible` changes (the same words as `go_to` transitions). A bottom sheet is
  `place: bottom` + `appear: slide_up`; a side menu is `place: left` + `appear: slide_right`.
- **`place: below x`** (also `above x`, `left of x`, `right of x`) puts a dropdown next to what opened it.
- **`on_back`** runs on the Android back button or back gesture; the code decides what back does.

## Piece 22: tabs and pages (Locked 3 Dec 2026, built 3 Dec 2026, not in an installer yet)

```vi
pages:
  arrange: pages
  size: max, max
  children:
    home_page
    search_page

home_tab:
  icon: home
  color: blue if (pages.page == home_page) else gray
  on_tap: go_to(home_page)
```

- **`arrange: pages`** shows one child at a time (the first, until the code goes elsewhere).
- **`go_to(page)`** switches that area, with the same transitions as screens (`go_to(search_page, fade)`);
  `go_to(screen)` still switches the whole screen.
- **`go_back()`** returns to the previous page or screen in the order visited; `on_back` decides what
  the back button does.
- **`pages.page`** is the page showing (filled by Vi, shown on hover).
- Pages keep their state when hidden. Swiping between pages only when the code writes `on_swipe`.
- A side menu (drawer) is a popup from piece 21, not a new concept.

## Piece 23: dates and time (Locked 3 Dec 2026, built 3 Dec 2026, not in an installer yet)

```vi
party_day = date(2026, 12, 25)

clock:
  text: "{now().weekday}, {now().time}"
sent:
  text: "Sent {message.sent.ago}"
party:
  text: "{time_until(party_day).days} days to go"

pick_day():
  day = choose_date()
  if day != empty:
    party_day = day
```

- Getting a date: `now()`, `date(2026, 12, 25)`, `date("2026-12-25")` (from APIs).
- Reading: `.date` (3 Dec 2026), `.time` (14:05), `.weekday` (Wednesday), `.ago` (3 minutes ago /
  in 2 days), `.day`, `.month`, `.year`, `.hour`, `.minute`. No formatting codes.
- Between two dates: `time_until(x)` / `time_since(x)` → `.days`, `.hours`, `.minutes`, `.seconds`,
  `.text` ("2 days, 3 hours"). Comparing: `if deadline < now():`.
- Picking: `choose_date()`, `choose_time()` (the phone's own picker; `empty` when cancelled).
- **Time always has a unit word**, wherever a time is expected: `second(s)`, `minute(s)`, `hour(s)`,
  `day(s)`, `week(s)`, `month(s)`, `year(s)` (months and years follow the calendar). A plain number is
  not a time: one way only. `wait(3 seconds)`, `every(0.03 seconds, step())`, `after(2 seconds, …)`,
  `notify("Drink water", 10 minutes)`, `load(url, 10 seconds)`, `shake(screen, 0.3 seconds)`,
  `now() + 3 days`. Attributes too: `animate: 0.3 seconds`, `frame_time: 0.1 seconds`, the splash's
  `seconds: 2` becomes `time: 2 seconds`. This changes existing code (`wait`, `every`, `animate`, splash)
  and the earlier pieces' plain-seconds examples; the build updates them all, with a quick fix that adds
  `seconds`.

## Piece 24: text and number helpers (Locked 3 Dec 2026, built 3 Dec 2026, not in an installer yet)

Written on the value, like the list helpers: a plain word when it needs nothing (`.count`, `.upper`),
brackets when it needs something (`.has("x")`, `.round(2)`).

- **Text:** `.upper`, `.lower`, `.count` (letters), `.first`, `.last`, `.has("@")`,
  `.starts_with("A")`, `.ends_with(".com")`, `.split(",")` (→ list), `list.join(", ")` (→ text),
  `.replace("cat", "dog")`, `.tidy` (no spaces at the start and end; not "trim"),
  `number("42")` (→ 42, or `empty` when it isn't a number).
- **Numbers:** `.round` (whole number), `.round(2)` (two decimals), `.commas` ("1,250,000"),
  `.money("NGN")` ("₦1,250.00"; separators follow the phone's language settings).
- **Lists of numbers:** `.total`, `.average`, `.biggest`, `.smallest` (not max / min: `max` already
  means full size).

## Piece 25: forms (Locked 3 Dec 2026, built 3 Dec 2026, not in an installer yet)

```vi
email_box:
  input: "Email"
  expects: email
  on_submit: focus(password_box)
password_box:
  input: "Password"
  expects: password
bio_box:
  input: "About you"
  expects: long_text
  limit: 200
volume:
  slider: 0 to 100
  on_change: set_volume(volume.value)
```

- **`expects: email | number | phone | password | long_text`**: the keyboard, hidden letters, or several
  lines that grow.
- **`limit: 200`**: the most letters that can be typed.
- **`focus(box)`** puts the cursor in a field; **`close_keyboard()`** hides the keyboard.
- **Checks are text helpers:** `.is_email`, `.is_number`, `.is_phone`. The code decides what to show;
  Vi never shows an error by itself.
- **`slider: 0 to 100`** is a container kind (like `input:` / `camera:`); the code styles it, Vi handles
  the dragging. Its number is in **`.value`** (filled by Vi); `on_change` runs as it moves.
- Checkboxes and switches are built from a container and `on_tap`; a dropdown is a popup with
  `place: below x` (piece 21).

## Piece 26: sharing and linking (Locked 3 Dec 2026, built 3 Dec 2026, not in an installer yet)

- **Sharing:** `share(x)` opens the phone's share sheet with text, a link, a photo, a video or a sound.
- **Clipboard:** `copy(text)`, `paste()` (`empty` when there is nothing).
- **Other apps:** `visit(url)` (exists), `call(number)`, `write_email(to, subject, text)`,
  `write_sms(number, text)`, `open_map(place)`. "write" because they only open the app filled in: the
  person still presses send; Vi never sends on someone's behalf.
- **Links that open the app:** `config: link: "myshop"` (myshop://…). `on_link` runs when the app is
  opened from a link; `opened_link()` gives the part after `myshop://`; the code decides what to do
  (`link.split("/")`, `go_to(…)`). Website links (https://myshop.com/…) need a file on that site: Vi
  generates it and says where it goes.

## Piece 27: maps (Locked 3 Dec 2026, built 3 Dec 2026, not in an installer yet)

```vi
shops_map:
  map: "Lagos"
  zoom: city
  size: max, 60
  on_tap: picked.text = "You tapped {shops_map.tapped.address}"
  children:
    shop_pin

shop_pin:
  repeat: s in shops
  place: s.spot
  icon: location_on
  on_tap: go_to(shop_page(s))
```

- **`map: place`** makes a container a map (like `camera:` / `input:`); the value, a place name or a
  location, is where it is centred, and changing it moves the map (`animate:` glides).
- **`zoom: country | city | street | building`**: words, not zoom numbers.
- **Locations:** `location(6.60, 3.35)`, `location("Lekki Phase 1")`; `my_location()` gives the same kind.
- **Pins are ordinary containers:** inside a map, `place:` takes a location. No marker concept; many pins
  come from `repeat:`.
- **Filled by Vi:** `map.tapped` (where the person tapped), `map.center` (where they dragged to).
- **Distance:** `a.distance_to(b)` → `.km`, `.miles`, `.text` ("2.3 km").
- A published Android app needs `maps_key: "…"` in `config`; the preview works without one. Route lines
  are a later piece.

## Piece 28: in-app purchases and ads (Locked 3 Dec 2026, built 3 Dec 2026, not in an installer yet)

Both need a phone build (not Expo Go). In the preview, purchases act as if they succeeded and ads are
Google's test ads (real ads during development get AdMob accounts banned).

- **Purchases:** `config: products: remove_ads, coins_100, pro_monthly` (names from the stores; Vi warns
  about unlisted ones). `buy(product)` opens the store's payment sheet → `true` when paid, `empty` when
  cancelled or failed (`last_error()` says why). `owns(product)`: bought once, or a subscription still
  active. Things bought again (coins) are added by the code, usually to a `saved` variable.
  `price_of(product)`: the store's formatted price. `restore_purchases()` (Apple requires the button).
- **Ads:** `config: ads: "ca-app-pub-…"` (the AdMob app id). `ad: banner` is a container kind (placed and
  sized like any box). `show_ad()`: a full-screen ad. `watch_ad()`: a rewarded ad → `true` only if
  watched to the end. `ask_ad_consent()`: Google's privacy question (needed in Europe), only when called.

## Piece 29: dark mode and themes (Locked 3 Dec 2026, built 3 Dec 2026, not in an installer yet)

```vi
themes:
  light:
    background: white
    ink: gray[900]
    accent: blue[600]
  dark:
    background: gray[900]
    ink: white
    accent: blue[300]

main home:
  color: background
  on_open: use_theme(dark if dark_mode() else light)
  on_dark_mode: use_theme(dark if dark_mode() else light)
```

- **`themes:`** is a top-level block (like `config:`), best kept in `theme.vi`, holding named themes
  (`light`, `dark`, or any others); each names its colours. "Theme", not "colors": a theme can later
  hold fonts and spacing too.
- Theme colour names are used like any colour (`color: background`, `text_style: ink`); they can't be
  built-in colour names (reserved names).
- **`use_theme(name)`** switches the whole app. **`dark_mode()`** says whether the phone is set to dark;
  **`on_dark_mode`** runs when it switches.
- The app does not follow the phone by itself: until the code calls `use_theme`, the first theme is used.
  Following the phone, or the person's own `saved` choice, is the code's decision.

## Piece 30: accessibility (Locked 3 Dec 2026, built 3 Dec 2026, not in an installer yet)

- **`spoken: "Delete task"`**: what a screen reader says for a container (mostly icons and pictures;
  text is read by itself). **`spoken: empty`** hides decoration from screen readers.
- **`announce(text)`** speaks a message through the screen reader, when one is on.
- Reading the phone's settings: `screen_reader()`, `reduce_motion()`, `text_scale()` (1 = normal).
- `button:` tells the screen reader it is a button (that is what `button:` means).
- **Text size:** text ignores the phone's larger-text setting unless `config: text_size: follow_phone`.
  The new-project templates already contain that line, so every new app starts accessible and nothing
  is hidden behaviour.
- **Studio warns** about a tap area smaller than a fingertip, text and background colours too close to
  read, and an icon with `on_tap` but no `spoken:`.

## Piece 31: more than one language (Locked 3 Dec 2026, built 3 Dec 2026, not in an installer yet)

For one app used by people who speak different languages. One-language apps never see any of this.

```vi
config:
  languages: english, yoruba, hausa

greeting:
  text: { english: "Hello", yoruba: "Ẹ n lẹ", hausa: "Sannu" }

add:
  button: { english: "Add a task", yoruba: "Fi iṣẹ́ kún un" }

check_email():
  error.text = { english: "That email doesn't look right", yoruba: "Ímeèlì yìí kò tọ̀nà" }

main home:
  on_open: use_language(phone_language())
```

- Translations sit inline, next to where the text is used, as an object whose keys are the languages
  listed in `config: languages:` (the owner's idea, with names instead of list positions: a plain list
  already means a list, and positions are easy to get wrong).
- It works anywhere text goes: attributes, buttons, `notify`, `announce`, functions.
- The first language is used until the code calls **`use_language(name)`**; a missing translation falls
  back to the first language. **`phone_language()`** gives the phone's language.
- `use_language(arabic)` (or another right-to-left language) also runs rows right to left. `.date`,
  `.ago` and `.money` follow the language in use.
- Studio lists every text that is missing a language.
- Considered and dropped: a separate `languages:` block matched by sentence (translations kept away from
  the code; breaks when a sentence changes).

## Piece 32: the escape hatch (Locked 3 Dec 2026, built 3 Dec 2026, not in an installer yet)

For what Vi doesn't cover (charts, confetti, payment SDKs…); the one technical place, for people who know
JavaScript.

```ts
// src/js/confetti.ts
export function celebrate() { /* … */ }
export function sales_chart({ data }: { data: number[] }) { return <BarChart data={data} />; }
```

```vi
config:
  packages: "react-native-confetti-cannon", "react-native-gifted-charts"

win():
  celebrate()

report:
  children:
    sales_chart(monthly_sales)
```

- `.js` / `.ts` / `.tsx` files in `src/` join the project like `.vi` files: their exports are seen
  everywhere, with no imports.
- Exported functions are Vi functions (async ones are waited for, like `wait`); exported components are
  containers that take values and can sit in `children:`.
- Values cross over directly: lists and objects are arrays and objects; `empty` is `null` / `undefined`.
- `config: packages:` lists npm packages; Vi installs them into the preview.
- Reserved built-in names apply; a name defined in both a `.vi` and a `.js` file is the usual duplicate
  error. Studio says when a package has native code that needs a phone build.
