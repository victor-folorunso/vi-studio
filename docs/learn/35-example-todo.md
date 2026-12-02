# Example: to-do app

The **To-do** template. `tasks.vi` holds the list and everything that changes it; the screen is built from a header, an input bar, one card per task (`repeat_by`) and an empty state that shows when the list is empty (`children: [a if (…) else b]`).

```
main.vi
config.vi
tasks.vi
theme.vi
components/empty_state.vi
components/header.vi
components/input_bar.vi
components/task_row.vi
```

## main.vi

```vi
<# A to-do list.
   config.vi    app name, icon and splash screen
   theme.vi     colours
   tasks.vi     the list and the functions that change it
   components/  the pieces the screen is built from #>
import config.vi
from theme.vi import page
from tasks.vi import tasks
from components/header.vi import header
from components/input_bar.vi import input_bar
from components/task_row.vi import task_row
from components/empty_state.vi import empty_state

main home:
  color: page
  self_padding_top: 24
  self_padding_left: 20
  self_padding_right: 20
  children_padding: 20
  children: [header, input_bar, task_list]

  <# Scrolls when the list is longer than the screen #>
  task_list:
    height: max
    scrollable: true
    children: [task_row(tasks) if (length(tasks) > 0) else empty_state]
```

## config.vi

```vi
<# App settings: name, version, launcher icon, splash screen and screen sizes.
   main.vi brings them in with `import config.vi`.
   Before your first store build, add a store id that never changes again:
     id: com.yourname.myapp #>
config:
  app_name: "{{app_name}}"
  version: "1.0.0"
  icon: \assets\icon.png
  splash:
    color: white
    logo: \assets\splash.png
    duration: 1
  screens:
    mobile: 0 to 600
    tablet: 600 to 1200
    desktop: 1200 to max
```

## tasks.vi

```vi
<# The list of tasks and everything that changes it. No screens here. #>
tasks = [
  { text: "Plan the week", done: true },
  { text: "Buy fresh flowers", done: false },
  { text: "Call grandma", done: false },
  { text: "Go for a run", done: false }
]

add_task(text):
  if (text != ""):
    tasks.add({ text: text, done: false })

toggle_task(task):
  task.done = !task.done

delete_task(task):
  tasks.remove(task)

done_count():
  n = 0
  for task in tasks:
    if (task.done):
      n = n + 1
  return n

<# How much is done, from 0 to 100 #>
progress():
  if (length(tasks) == 0):
    return 0
  return done_count() * 100 / length(tasks)

summary():
  if (length(tasks) == 0):
    return "Nothing on the list"
  if (done_count() == length(tasks)):
    return "All done. Time for a break!"
  return "{done_count()} of {length(tasks)} done"
```

## theme.vi

```vi
<# The app's colours, in one place. Change one here and every screen follows. #>
violet = rgb(109, 74, 255)
violet_soft = rgb(237, 233, 255)
ink = rgb(28, 25, 46)
muted = rgb(124, 120, 145)
faint = rgb(190, 186, 206)
page = rgb(247, 246, 252)
track = rgb(230, 227, 243)
```

## components/empty_state.vi

```vi
from theme.vi import *

<# Shown when the list is empty #>
empty_state:
  width: max
  self_padding_top: 48
  children_padding: 10
  align_children: center
  children: [empty_badge, empty_title, empty_text]

  empty_badge:
    width: 20
    height: 20
    shape: circle
    color: violet_soft
    align_children: center
    children: [empty_icon]

    empty_icon:
      type: icon
      icon: "check"
      icon_size: 34
      color: violet

  empty_title:
    text_content: "You're all clear"
    text_font: bold
    text_font_size: 20
    text_color: ink

  empty_text:
    text_content: "Add a task above to get started."
    text_font_size: 15
    text_color: muted
```

## components/header.vi

```vi
from theme.vi import *
from tasks.vi import progress, summary

<# Title, how much is done, and a bar that fills up #>
header:
  width: max
  children_padding: 6
  children: [eyebrow, title, summary_line, bar]

  eyebrow:
    text_content: "TODAY"
    text_font: bold
    text_font_size: 13
    text_color: violet

  title:
    text_content: "My tasks"
    text_font: bold
    text_font_size: 32
    text_color: ink

  summary_line:
    text_content: summary()
    text_font_size: 15
    text_color: muted

  bar:
    width: max
    height: 2
    shape: sqircle
    color: track
    margin: [8, 0, 0, 0]
    children: [bar_fill]

    bar_fill:
      width: progress()
      height: max
      shape: sqircle
      color: violet
```

## components/input_bar.vi

```vi
from theme.vi import *
from tasks.vi import add_task

<# Add what was typed, then empty the field #>
add_from_input():
  add_task(new_task.text_content)
  new_task:
    text_content: ""

<# A white bar with a text field and a round + button #>
input_bar:
  width: max
  color: white
  shape: sqircle
  self_padding_top: 8
  self_padding_bottom: 8
  self_padding_left: 8
  self_padding_right: 8
  children: [new_task, add_button]

new_task:
  type: input
  width: 84
  placeholder: "Add a task…"
  on_click: add_from_input()

add_button:
  width: 14
  height: 14
  shape: circle
  color: violet
  align_children: center
  on_click: add_from_input()
  children: [add_icon]

  add_icon:
    type: icon
    icon: "plus"
    icon_size: 26
    color: white
```

## components/task_row.vi

```vi
from theme.vi import *
from tasks.vi import toggle_task, delete_task

<# One white card per task. repeat_by makes one for each item in the list. #>
task_row(tasks):
  task = tasks[repeat_by.index]
  repeat_by: 1, length(tasks)
  width: max
  color: white
  shape: sqircle
  children_padding: 10
  self_padding_top: 14
  self_padding_bottom: 14
  self_padding_left: 14
  self_padding_right: 14
  on_swipe_left: delete_task(task)
  children: [check(task), task_text(task), delete_button(task)]

check(task):
  type: icon
  width: 10
  icon: "check_circle" if (task.done) else "circle_outline"
  icon_size: 26
  color: violet if (task.done) else faint
  on_click: toggle_task(task)

task_text(task):
  width: 74
  text_content: task.text
  text_font_size: 17
  text_font: "strikethrough" if (task.done) else "normal"
  text_color: muted if (task.done) else ink
  on_click: toggle_task(task)

delete_button(task):
  type: icon
  width: 10
  icon: "close"
  icon_size: 20
  color: faint
  on_click: delete_task(task)
```
