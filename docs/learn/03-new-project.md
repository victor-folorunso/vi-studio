# Projects and templates

A Vi project is a folder. Its app starts in **main.vi**; everything else is in files that
main.vi imports.

- **File → New Project…** asks for a name, a place and a template, then creates the folder
  and opens it.
- Opened an **empty folder**? The Explorer shows **Create blank project**. One click writes a
  small app into the folder and opens main.vi. Under it, **or start from a template…** offers
  the other templates. (A folder that already has .vi files is left alone.)

The templates are small, finished apps you can learn from and change:

| Template | What it is |
|---|---|
| Blank | One welcome card: main.vi and config.vi, nothing else. |
| Counter | A tally with a goal, a progress bar and round buttons. |
| To-do | Tasks you add, tick off and delete, with an empty state. |
| Tic-tac-toe | Two players, a 3×3 board and a running score. |
| Comet Glide | A tap-to-fly arcade game: steer a comet through gates of light. |

Every template is laid out the same way, so you always know where to look:

```
main.vi         the main screen; imports the rest
config.vi       app name, version, icon, splash screen
theme.vi        the colours
tasks.vi        the data and the functions that change it (game.vi, world.vi … in others)
components/     one file per piece of the screen
assets/         icon.png and splash.png
```

The lesson **Imports: one app, many files** explains how the files find each other.
