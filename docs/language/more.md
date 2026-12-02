# More of the language

New parts of Vi that the wiki doesn't cover yet. The Learn lessons take these sections by heading.

## Console programs

Not every program draws a screen. Vi is also a normal language for calculations, data
and small tools. Mark a **function** with `main` instead of a container, and Vi runs it
once as a *console program*: no screen, just what it prints.

```vi
main hello():
  print("Hello from a console program")
```

- `print(value, …)` writes one line. Several values are joined with spaces: `print("Total:", total)`.
- The main function takes no parameters. It can call your other functions, use variables,
  loops and `wait_sec()`.
- In Vi Studio the phone shows a **Console** screen with everything printed, and a
  **Run again** button. On a real phone (Expo Go) you see the same console screen.
- A file can have both a `main` container and a `main` function. Then the app shows the
  screen and runs the function once when it starts (handy for setting things up).

`print()` works in apps too: the lines go to the **Output** panel.

## Projects with several files

A small example fits in one file. A real app reads better when each file does one job,
the way every Vi Studio template is laid out:

```
my-app/
  main.vi              the main screen: imports the rest and puts it together
  config.vi            app name, icon, splash screen, store id
  theme.vi             colours (and other values) used everywhere
  tasks.vi             the data, and the functions that change it
  components/
    header.vi          one piece of the screen per file
    task_row.vi
  assets/              icon.png, splash.png and your images
```

Bring in what a file needs with `import` or `from … import …`. Paths start at the project
folder; `\` and `/` both work, and `.vi` may be left out.

```vi
<# main.vi #>
import config.vi
from theme.vi import page
from tasks.vi import tasks
from components/header.vi import header
from components/task_row.vi import task_row

main home:
  color: page
  children: [header, task_row(tasks)]
```

```vi
<# components/header.vi #>
from theme.vi import *
from tasks.vi import summary

header:
  width: max
  children: [title, summary_line]

  title:
    text_content: "My tasks"
    text_font: bold
    text_font_size: 32
    text_color: ink

  summary_line:
    text_content: summary()
    text_color: muted
```

- `from file.vi import a, b` brings in the named containers, functions and variables
  (each must exist in that file). Naming them shows at a glance where things come from.
- `from file.vi import *` and `import file.vi` bring in everything in the file. `import config.vi`
  is the usual way to bring in the app's settings.
- Every file imports what **it** uses: `components/header.vi` imports `theme.vi` itself, even
  though `main.vi` does too. A file never sees names it did not import.
- An imported file can import other files. A name may be defined in only one file.
- Only the file you run picks the entry: a `main` in an imported file is ignored. In a project
  that is `main.vi`; the other files need no `main`.
- Errors inside an imported file are shown in that file, and **Go to Definition** jumps to it.
- Renaming or moving a file in the Explorer updates the import lines that point at it.

## Config in its own file

Keep the `config:` block in **config.vi** and bring it in from main.vi with `import config.vi`.
Every new project starts this way.

```vi
<# config.vi #>
config:
  app_name: "Tasks"
  version: "1.0.0"
  icon: \\assets\\icon.png
  splash:
    color: white
    logo: \\assets\\splash.png
    duration: 1
```

```vi
<# main.vi #>
import config.vi

main home:
  text_content: config.app_name
```

- A `config:` in an imported file counts for the whole app, and `config.app_name` works in every file.
- If main.vi has a `config:` too, the two are merged and main.vi's values win; Vi warns about each
  key that is set in both places.
- Keep one config. When two imported files both have one, Vi warns and the first file imported wins.

## Store id and version

Two `config:` keys matter when you publish to Google Play or the App Store
(see the lesson **Build for Android and iOS**):

- `id:` the store id, written like a reversed web address: `id: com.yourname.tasks`. It is
  made from the app name when you leave it out, but set it before your first store build:
  **never change it after publishing**, or the stores see a different app.
- `version:` the version people see in the store, like `"1.2.0"`. Raise it for each release.
  Build numbers are counted up for you.

```vi
config:
  app_name: "Tasks"
  id: com.yourname.tasks
  version: "1.2.0"
```

## Timers and game loops

`every(seconds, action)` runs an action again and again, and the screen redraws after each run.
That is all a clock, an animation or a game needs. It gives back a timer; `stop(timer)` ends it.

```vi
seconds = 0
ticking = 0

tick():
  seconds = seconds + 1

start():
  ticking = every(1, tick())

pause():
  stop(ticking)
```

- The action is written like an event handler: `tick()`, or `[move(), draw()]` for several.
- `every(0.03, step())` runs about 33 times a second: a smooth game loop. It never runs faster
  than about 60 times a second.
- When you edit the code, the old version's timers stop by themselves.

Games usually need two more things:

- `on_touch: jump()` runs the moment a finger lands, without waiting for it to lift and without
  the tap highlight that `on_click` shows. Use it for "tap to jump".
- `position: [x, y]` places a container's middle at x % across and y % down its parent. Change
  x and y in your step function and the container moves.
- `rgb(r, g, b, opacity)` takes a fourth value from 0 (see-through) to 1 (solid), handy for glows.

The template **Comet Glide** is a whole game built this way (lesson **Example: Comet Glide**).

## Organise your project

- **One job per file.** `config.vi` for settings, `theme.vi` for colours, a data file
  (`tasks.vi`, `game.vi`) for the variables and the functions that change them, and one file per
  piece of the screen in `components/`. `main.vi` stays short: imports, then the main container.
- **Colours in one place.** Name them once in `theme.vi` (`violet = rgb(109, 74, 255)`) and use
  the names everywhere. Changing the look of the app is then a one-line edit.
- **Data apart from looks.** A data file has no containers; a component file has no data of its own.
  Then you can change how a task looks without touching how tasks are stored.
- **Nest what belongs to one parent** (lesson **Scope**), keep shared pieces at the top level of
  their file.
- **Name things for what they are**: `task_row`, `score_card`, `add_task()`.
- **A comment at the top of each file** saying what it holds helps you, and anyone reading.

## Nesting containers

A container used by only one parent belongs inside that parent. Nested containers are
private to their parent, keep the top level short, and fold away with the parent.

```vi
main main_screen:
  children: [header, body]

  header:
    height: 10
    children: [title]

    title:
      text_content: "My app"

  body:
    height: max
```

Keep a container at the top level when several parents use it, or when a function changes
it by name. **Format Document** nests single-use containers for you (turn this off in
Settings → *Nest single-use containers*), and the light bulb offers it too.

## Screens fill the phone

The `main` container, and any container you open with `go_to()`, fills the whole screen
unless you give it a `width` or `height`. You don't need `width: max` and `height: max`
on a screen.

Your app never draws under the notch, the status bar or the home indicator: Vi keeps it
inside the phone's *safe area*, and moves it up when the keyboard opens.
