# Vi Language: Complete Examples

Example 1 fits in one file, like the snippets in the lessons. Examples 2 to 5 are the Vi Studio
project templates, split into files the way real apps are: `main.vi` puts the screen together,
`config.vi` holds the app settings, and data, colours and components each have their own file.
(They are written from `templates/` by `docs/tools/build-examples.mjs`.)

---

## Example 1: Counter App

```vi
<# Data #>
current_index = 0

<# Functions #>
increment_counter():
  current_index = current_index + 1

<# Main App #>
main main_screen:
  color: white
  height: max
  width: max
  children: [header, body]

header:
  height: 12
  width: max
  color: purple[300]
  align_children: center
  children: [header_text]

header_text:
  text_content: "Simple Counter App"
  text_font: bold
  text_font_size: 16

body:
  height: max
  width: max
  children: [counter, fab]

counter:
  width: 30
  height: 30
  align_self: center
  align_children: center
  text_content: "{current_index}"
  color: purple[300]
  shape: sqircle

fab:
  width: 15
  height: 15
  shape: circle
  color: blue
  align_self: bottom, right
  align_children: center
  children: [icon_container]

icon_container:
  type: icon
  icon: "plus"
  color: white
  on_click: increment_counter()
```

---

## Example 2: Counter With a Goal

The **Counter** template: the counter from *Your first app*, grown into a small app. The count and its functions live in `counter.vi`, the colours in `theme.vi`, and each piece of the screen in `components/`. `main.vi` only puts the pieces together. Two spaces with `height: max` share the free room, so the card floats in the middle and the buttons sit near your thumb.

```
main.vi
config.vi
counter.vi
theme.vi
components/progress_card.vi
components/round_button.vi
```

### main.vi

```vi
<# A counter with a goal.
   config.vi    app name, icon and splash screen
   theme.vi     colours
   counter.vi   the count and the functions that change it
   components/  the pieces the screen is built from #>
import config.vi
from theme.vi import *
from counter.vi import reset
from components/progress_card.vi import progress_card
from components/round_button.vi import round_button

main home:
  color: page
  self_padding_top: 24
  self_padding_left: 20
  self_padding_right: 20
  self_padding_bottom: 24
  children_padding: 24
  align_children: top, center
  children: [header, space_above, progress_card, space_below, buttons, reset_link]

  header:
    width: max
    children_padding: 4
    children: [eyebrow, title]

    eyebrow:
      text_content: "COUNTER"
      text_font: bold
      text_font_size: 13
      text_color: violet

    title:
      text_content: "Today's tally"
      text_font: bold
      text_font_size: 30
      text_color: ink

  buttons:
    width: max
    children_direction: row
    children_padding: 20
    align_children: center
    children: [round_button(-1, 18, false), round_button(1, 26, true), round_button(5, 18, false)]

  reset_link:
    type: link
    text_content: "Start over"
    text_color: muted
    on_click: reset()

<# The two spaces share the free height: the card floats in the middle
   and the buttons sit low, near your thumb. #>
space_above, space_below:
  height: max
```

### config.vi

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

### counter.vi

```vi
<# The data and what can change it. No screens here. #>
count = 0
goal = 20

change(amount):
  count = count + amount
  if (count < 0):
    count = 0

reset():
  count = 0

<# How far to the goal, from 0 to 100 #>
progress():
  if (count >= goal):
    return 100
  return count * 100 / goal

status():
  if (count >= goal):
    return "Goal reached. Nice work!"
  return "{goal - count} more to reach {goal}"
```

### theme.vi

```vi
<# The app's colours, in one place. Change one here and every screen follows. #>
violet = rgb(109, 74, 255)
violet_soft = rgb(237, 233, 255)
ink = rgb(28, 25, 46)
muted = rgb(124, 120, 145)
page = rgb(247, 246, 252)
track = rgb(230, 227, 243)
```

### components/progress_card.vi

```vi
from theme.vi import *
from counter.vi import count, goal, progress, status

<# The white card with the big number and a bar that fills up to the goal #>
progress_card:
  width: max
  color: white
  shape: sqircle
  self_padding_top: 28
  self_padding_bottom: 28
  self_padding_left: 24
  self_padding_right: 24
  children_padding: 14
  align_children: center
  children: [big_number, caption, bar, status_line]

  big_number:
    text_content: "{count}"
    text_font: bold
    text_font_size: 88
    text_color: violet

  caption:
    text_content: "taps today"
    text_font_size: 15
    text_color: muted

  bar:
    width: max
    height: 3
    shape: sqircle
    color: track
    children: [bar_fill]

    bar_fill:
      width: progress()
      height: max
      shape: sqircle
      color: violet

  status_line:
    text_content: status()
    text_font: semibold
    text_font_size: 15
    text_color: ink
```

### components/round_button.vi

```vi
from theme.vi import *
from counter.vi import change

<# A round button that changes the count by `amount`.
   The big one (the + 1) is filled; the others are soft. #>
round_button(amount, size, filled):
  width: size
  height: size
  shape: circle
  color: violet if (filled) else violet_soft
  align_children: center
  on_click: change(amount)
  children: [round_button_label(amount, filled)]

round_button_label(amount, filled):
  text_content: "+{amount}" if (amount > 0) else "{amount}"
  text_font: bold
  text_font_size: 26 if (filled) else 18
  text_color: white if (filled) else violet
```

---

## Example 3: To-Do App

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

### main.vi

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

### config.vi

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

### tasks.vi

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

### theme.vi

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

### components/empty_state.vi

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

### components/header.vi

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

### components/input_bar.vi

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

### components/task_row.vi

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

---

## Example 4: Tic-tac-toe

The **Tic-tac-toe** template. `game.vi` knows whose turn it is and the score; `components/board.vi` draws the 3 × 3 board with `repeat_by: 3, 3` and checks for a winner by reading the cells `cell.X0Y0` … `cell.X2Y2`.

```
main.vi
config.vi
game.vi
theme.vi
components/board.vi
components/scoreboard.vi
```

### main.vi

```vi
<# Tic-tac-toe for two players on one phone.
   config.vi    app name, icon and splash screen
   theme.vi     colours
   game.vi      whose turn it is and the score
   components/  the board and the scoreboard #>
import config.vi
from theme.vi import *
from game.vi import status
from components/board.vi import board, new_game
from components/scoreboard.vi import scoreboard

main home:
  color: page
  self_padding_top: 24
  self_padding_left: 20
  self_padding_right: 20
  self_padding_bottom: 24
  children_padding: 20
  children: [header, scoreboard, board, status_line, new_game_button]

  header:
    width: max
    children_padding: 4
    children: [eyebrow, title]

    eyebrow:
      text_content: "TWO PLAYERS"
      text_font: bold
      text_font_size: 13
      text_color: violet

    title:
      text_content: "Tic-tac-toe"
      text_font: bold
      text_font_size: 30
      text_color: ink

  status_line:
    width: max
    align_children: center
    text_content: status()
    text_font: bold
    text_font_size: 22
    text_color: ink

  new_game_button:
    type: button
    width: max
    color: violet
    text_content: "New game"
    on_click: new_game()
```

### config.vi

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

### game.vi

```vi
<# Whose turn it is, who won, and the running score. No screens here. #>
current_player = "X"
game_over = false
winner = ""
x_wins = 0
o_wins = 0
draws = 0

<# Called once when a game ends: "X", "O" or "Draw" #>
finish(result):
  game_over = true
  winner = result
  if (result == "X"):
    x_wins = x_wins + 1
  else if (result == "O"):
    o_wins = o_wins + 1
  else:
    draws = draws + 1

next_turn():
  current_player = "O" if (current_player == "X") else "X"

status():
  if (not game_over):
    return "{current_player}'s turn"
  if (winner == "Draw"):
    return "It's a draw"
  return "{winner} wins!"
```

### theme.vi

```vi
<# The app's colours, in one place. Change one here and every screen follows. #>
violet = rgb(109, 74, 255)
violet_soft = rgb(237, 233, 255)
coral = rgb(255, 122, 89)
coral_soft = rgb(255, 236, 230)
ink = rgb(28, 25, 46)
muted = rgb(124, 120, 145)
page = rgb(247, 246, 252)
cell_color = rgb(242, 240, 250)
```

### components/board.vi

```vi
from theme.vi import *
from game.vi import *

<# The 3 × 3 board. Each cell is one copy of `cell` (repeat_by: 3, 3),
   named X0Y0 … X2Y2 by column and row. #>
board:
  width: max
  color: white
  shape: sqircle
  self_padding_top: 14
  self_padding_bottom: 14
  align_children: center
  children: [cell]

cell:
  repeat_by: 3, 3
  children_padding: 10
  width: 28
  height: 28
  shape: sqircle
  color: cell_color
  align_children: center
  text_content: ""
  text_font: bold
  text_font_size: 46
  on_click: make_move(cell)

make_move(target):
  if (not game_over and target.text_content == ""):
    target:
      text_content: current_player
      text_color: violet if (current_player == "X") else coral
    check_winner()
    if (not game_over):
      next_turn()

<# Same mark three times in a line? #>
line(a, b, c):
  return a != "" and a == b and b == c

check_winner():
  A = cell.X0Y0.text_content
  B = cell.X1Y0.text_content
  C = cell.X2Y0.text_content
  D = cell.X0Y1.text_content
  E = cell.X1Y1.text_content
  F = cell.X2Y1.text_content
  G = cell.X0Y2.text_content
  H = cell.X1Y2.text_content
  I = cell.X2Y2.text_content
  if (line(A, B, C) or line(A, D, G) or line(A, E, I)):
    finish(A)
  else if (line(D, E, F) or line(B, E, H) or line(C, E, G)):
    finish(E)
  else if (line(G, H, I) or line(C, F, I)):
    finish(I)
  else:
    all_filled = true
    for c in cell.children:
      if (c.text_content == ""):
        all_filled = false
    if (all_filled):
      finish("Draw")

new_game():
  for c in cell.children:
    c:
      text_content: ""
  current_player = "X"
  game_over = false
  winner = ""
```

### components/scoreboard.vi

```vi
from theme.vi import *
from game.vi import *

<# Three small cards: X's wins, draws, O's wins.
   The card of the player whose turn it is lights up. #>
scoreboard:
  width: max
  children_padding: 10
  align_children: center
  children: [score_card("X", x_wins, violet, violet_soft), score_card("Draws", draws, muted, white), score_card("O", o_wins, coral, coral_soft)]

score_card(label, value, accent, glow):
  width: 30
  color: glow if (label == current_player and not game_over) else white
  shape: sqircle
  self_padding_top: 12
  self_padding_bottom: 12
  align_children: center
  children: [score_value(value, accent), score_label(label)]

score_value(value, accent):
  text_content: "{value}"
  text_font: bold
  text_font_size: 26
  text_color: accent

score_label(label):
  text_content: label
  text_font: semibold
  text_font_size: 13
  text_color: muted
```

---

## Example 5: Comet Glide

The **Comet Glide** template: an arcade game. Tap to push the comet up, gravity pulls it down, and gates of light slide in from the right. `play.vi` runs the game loop with `every(0.03, step())` and ends it with `stop(loop)`; everything is placed with `position: [x, y]`, `on_touch` reacts the moment a finger lands, and `on_collide` notices when the comet touches a pillar. The sky is 1.6 times as tall as it is wide, which is why heights are multiplied by `TALL`.

```
main.vi
config.vi
play.vi
theme.vi
world.vi
components/comet.vi
components/gates.vi
components/panels.vi
components/sky.vi
```

### main.vi

```vi
<# Comet Glide: tap to keep a comet in the air and weave it through
   gates of light. Each gate you pass is a point.
   config.vi    app name, icon and splash screen
   theme.vi     night-sky colours
   world.vi     what is in the game and where it is
   play.vi      the rules: tap, gravity, gates, score, crash
   components/  stars, the comet, the gates and the cards on top #>
import config.vi
from theme.vi import sky
from world.vi import stars, gates
from play.vi import tap, hit
from components/sky.vi import star
from components/comet.vi import comet_parts, comet_head
from components/gates.vi import gate_top, gate_bottom
from components/panels.vi import score_display, ready_card, over_card

main home:
  color: sky
  children: [field]

  <# The playing area: 1.6 times as tall as it is wide (TALL in world.vi).
     Everything inside is placed with position: [x, y]. #>
  field:
    width: max
    height: 160
    align_self: center
    children_direction: column
    on_touch: tap()
    <# The moment the comet's head overlaps any pillar, it crashes #>
    on_collide: [
      [comet_head, gate_top]: hit(),
      [comet_head, gate_bottom]: hit()
    ]
    children: [
      star(stars[0]), star(stars[1]), star(stars[2]), star(stars[3]), star(stars[4]),
      star(stars[5]), star(stars[6]), star(stars[7]), star(stars[8]), star(stars[9]),
      gate_top(gates[0]), gate_bottom(gates[0]),
      gate_top(gates[1]), gate_bottom(gates[1]),
      gate_top(gates[2]), gate_bottom(gates[2]),
      comet_parts,
      score_display, ready_card, over_card
    ]
```

### config.vi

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
    color: rgb(14, 16, 38)
    logo: \assets\splash.png
    duration: 1
  screens:
    mobile: 0 to 600
    tablet: 600 to 1200
    desktop: 1200 to max
```

### play.vi

```vi
<# The rules: tapping, falling, moving the gates, scoring and crashing. #>
from world.vi import *

GRAVITY = 0.16
LIFT = -2.4
loop = 0

<# One tap anywhere on the sky #>
tap():
  if (state == "ready"):
    start()
  else if (state == "playing"):
    speed_y = LIFT
  else:
    state = "ready"
    reset_world()

start():
  reset_world()
  state = "playing"
  speed_y = LIFT
  <# step() runs about 33 times a second, until stop(loop) #>
  loop = every(0.03, step())

step():
  trail = [comet_y, trail[0], trail[1]]
  speed_y = speed_y + GRAVITY
  if (speed_y > 3):
    speed_y = 3
  comet_y = comet_y + speed_y
  if (comet_y < 2):
    comet_y = 2
    speed_y = 0
  move_gates()
  drift_stars()
  if (comet_y > 98):
    crash()

<# The gates speed up a little with every point #>
gate_speed():
  return 0.85 + score * 0.02 if (score < 25) else 1.35

move_gates():
  for gate in gates:
    gate.x = gate.x - gate_speed()
    if (not gate.passed and gate.x + GATE_WIDTH / 2 < COMET_X):
      gate.passed = true
      score = score + 1
    if (gate.x < -10):
      gate.x = gate.x + 180
      gate.gap_y = new_gap()
      gate.passed = false

drift_stars():
  for s in stars:
    s.x = s.x - 0.08
    if (s.x < -2):
      s.x = 102

<# The comet touched a pillar (see on_collide in main.vi) #>
hit():
  if (state == "playing"):
    crash()

crash():
  stop(loop)
  state = "over"
  if (score > best):
    best = score
```

### theme.vi

```vi
<# Night-sky colours. rgb() takes a 4th value for see-through colours (0 to 1). #>
sky = rgb(14, 16, 38)
star_light = rgb(255, 255, 255, 0.55)
gate_glow = rgb(124, 92, 255, 0.28)
gate_core = rgb(176, 150, 255)
comet_core = rgb(255, 221, 120)
comet_glow = rgb(255, 190, 80, 0.25)
tail_1 = rgb(255, 190, 80, 0.55)
tail_2 = rgb(255, 160, 80, 0.35)
tail_3 = rgb(255, 130, 80, 0.18)
text_soft = rgb(255, 255, 255, 0.65)
panel = rgb(32, 34, 70, 0.92)
```

### world.vi

```vi
<# Everything in the game world, and how to set it up again.
   Across: x goes from 0 (left) to 100 (right), as a % of the sky's width.
   Down:   y goes from 0 (top) to 100 (bottom), as a % of the sky's height.
   Sizes (width, height) are a % of the width, and the sky is 1.6 times
   as tall as it is wide, so a height of 1.6 covers 1 step of y. #>
TALL = 1.6
COMET_X = 25
GAP = 30
GATE_WIDTH = 16

<# "ready" (waiting for a tap), "playing" or "over" #>
state = "ready"
score = 0
best = 0

comet_y = 45
speed_y = 0
<# where the comet was a moment ago: drawn as its tail #>
trail = [45, 45, 45]

<# Three gates of light. Each has an opening around gap_y. #>
gates = [
  { x: 110, gap_y: 50, passed: false },
  { x: 170, gap_y: 40, passed: false },
  { x: 230, gap_y: 60, passed: false }
]

stars = [
  { x: 8, y: 12, size: 1.2 }, { x: 22, y: 64, size: 0.8 }, { x: 35, y: 30, size: 1.0 },
  { x: 47, y: 85, size: 1.4 }, { x: 58, y: 18, size: 0.8 }, { x: 66, y: 52, size: 1.2 },
  { x: 74, y: 76, size: 0.9 }, { x: 83, y: 38, size: 1.3 }, { x: 91, y: 8, size: 0.8 },
  { x: 96, y: 92, size: 1.1 }
]

new_gap():
  return random(number in range(25, 76))

reset_world():
  score = 0
  comet_y = 45
  speed_y = 0
  trail = [45, 45, 45]
  n = 0
  for gate in gates:
    gate.x = 110 + n * 60
    gate.gap_y = new_gap()
    gate.passed = false
    n = n + 1
```

### components/comet.vi

```vi
from theme.vi import *
from world.vi import COMET_X, comet_y, trail

<# The comet: a tail of fading sparks that follows where it just was,
   a soft glow, and a bright head. #>
<# It covers the whole sky (same size as the field), so its parts can use
   the same x and y as everything else. #>
comet_parts:
  width: 100
  height: 160
  position: [50, 50]
  children_direction: column
  children: [spark(trail[2], 9.5, 2.6, tail_3), spark(trail[1], 7, 3.4, tail_2), spark(trail[0], 4.5, 4.4, tail_1), comet_halo, comet_head]

spark(y, behind, size, tint):
  width: size
  height: size
  shape: circle
  color: tint
  position: [COMET_X - behind, y]

comet_halo:
  width: 12
  height: 12
  shape: circle
  color: comet_glow
  position: [COMET_X, comet_y]

comet_head:
  width: 6
  height: 6
  shape: circle
  color: comet_core
  position: [COMET_X, comet_y]
```

### components/gates.vi

```vi
from theme.vi import *
from world.vi import TALL, GAP, GATE_WIDTH

<# A gate is two pillars of light with an opening between them.
   The top pillar runs from above the screen (y = -40) down to the opening,
   the bottom one from the opening down below the screen (y = 140).
   A pillar's middle is halfway between its two ends. #>
gate_top(gate):
  width: GATE_WIDTH
  height: (gate.gap_y - GAP / 2 + 40) * TALL
  position: [gate.x, (gate.gap_y - GAP / 2 - 40) / 2]
  shape: sqircle
  color: gate_glow
  align_children: center
  children: [pillar_core]

gate_bottom(gate):
  width: GATE_WIDTH
  height: (140 - gate.gap_y - GAP / 2) * TALL
  position: [gate.x, (140 + gate.gap_y + GAP / 2) / 2]
  shape: sqircle
  color: gate_glow
  align_children: center
  children: [pillar_core]

<# The bright line in the middle of each pillar #>
pillar_core:
  width: 30
  height: max
  shape: sqircle
  color: gate_core
```

### components/panels.vi

```vi
from theme.vi import *
from world.vi import state, score, best

<# The score at the top while you play #>
score_display:
  width: 40
  position: [50, 9]
  align_children: center
  visibility: state == "playing"
  text_content: "{score}"
  text_font: bold
  text_font_size: 48
  text_color: white

<# Before the first tap #>
ready_card:
  width: 80
  position: [50, 25]
  color: panel
  shape: sqircle
  self_padding_top: 28
  self_padding_bottom: 28
  children_padding: 8
  align_children: center
  visibility: state == "ready"
  children: [game_title, game_tagline, tap_hint, best_line]

  game_title:
    text_content: "Comet Glide"
    text_font: bold
    text_font_size: 34
    text_color: white

  game_tagline:
    text_content: "Weave through the gates of light"
    text_font_size: 15
    text_color: text_soft

  tap_hint:
    margin: [16, 0, 0, 0]
    text_content: "Tap to fly"
    text_font: bold
    text_font_size: 18
    text_color: comet_core

  best_line:
    text_content: "Best: {best}"
    text_font_size: 14
    text_color: text_soft

<# After a crash #>
over_card:
  width: 80
  position: [50, 25]
  color: panel
  shape: sqircle
  self_padding_top: 28
  self_padding_bottom: 28
  children_padding: 6
  align_children: center
  visibility: state == "over"
  children: [over_title, over_score, over_best, over_hint]

  over_title:
    text_content: "Comet down!"
    text_font: bold
    text_font_size: 28
    text_color: white

  over_score:
    text_content: "{score}"
    text_font: bold
    text_font_size: 64
    text_color: comet_core

  over_best:
    text_content: "New best!" if (score == best and score > 0) else "Best: {best}"
    text_font: semibold
    text_font_size: 16
    text_color: text_soft

  over_hint:
    margin: [14, 0, 0, 0]
    text_content: "Tap to try again"
    text_font_size: 15
    text_color: text_soft
```

### components/sky.vi

```vi
from theme.vi import *

<# A tiny star. Stars drift slowly left, behind everything else. #>
star(s):
  width: s.size
  height: s.size
  shape: circle
  color: star_light
  position: [s.x, s.y]
```
