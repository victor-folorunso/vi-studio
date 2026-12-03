# Vi Language: Complete Examples

Example 1 fits in one file, like the examples in the lessons. Examples 2 to 5 are the Vi Studio
project templates, split into files the way real apps are: `src/main.vi` puts the screen together,
`src/config.vi` holds the app settings, and data, colours and components each have their own file.
(They are written from `templates/` by `docs/tools/build-examples.mjs`.)

---

## Example 1: Counter App

```vi
# Data
count = 0

# Functions
increment():
  count = count + 1

# The screen
main main_screen:
  color: white
  children:
    header:
      size: max, 12
      color: purple[300]
      arrange: center
      children:
        header_text:
          text: "Simple Counter App"
          text_style: 16, bold
    body:
      size: max, max
      arrange: center
      children:
        counter:
          size: 30
          shape: rounded
          color: purple[600]
          arrange: center
          text: "{count}"
          text_style: 32, white
        fab:
          place: bottom right
          size: 15
          space_around: 16
          shape: circle
          color: blue
          arrange: center
          on_tap: increment()
          children:
            plus:
              icon: plus
              text_style: 28, white
```

---

## Example 2: Counter With a Goal

The **Counter** template: the counter from *Your first app*, grown into a small app. The count and its functions live in `src/counter.vi`, the colours in `src/theme.vi`, and each piece of the screen in `src/components/`. `src/main.vi` only puts the pieces together; every file sees the names in every other file, so there are no imports. Two spaces with `size: max` share the free room, so the card floats in the middle and the buttons sit near your thumb.

```
src/main.vi
src/config.vi
src/counter.vi
src/theme.vi
src/components/progress_card.vi
src/components/round_button.vi
```

### src/main.vi

```vi
<# A counter with a goal.
   config.vi    app name, icon and splash screen
   theme.vi     colours
   counter.vi   the count and the functions that change it
   components/  the pieces the screen is built from #>

main home:
  color: page
  space_inside: top bottom 24, left right 20
  space_between: 24
  arrange: top center
  children:
    header
    space_above
    progress_card
    space_below
    buttons
    reset_link

  header:
    size: max, auto
    space_between: 4
    children:
      eyebrow
      title

    eyebrow:
      text: "COUNTER"
      text_style: 13, bold, violet

    title:
      text: "Today's tally"
      text_style: 30, bold, ink

  buttons:
    size: max, auto
    arrange: row, center
    space_between: 20
    children:
      round_button(-1, 18, false)
      round_button(1, 26, true)
      round_button(5, 18, false)

  reset_link:
    text: "Start over"
    text_style: muted, underline
    space_inside: 12, left right 16
    on_tap: start_over()

<# The two spaces share the free height: the card floats in the middle
   and the buttons sit low, near your thumb. #>
space_above, space_below:
  size: auto, max
```

### src/config.vi

```vi
<# App settings: name, version, launcher icon, splash screen and screen sizes.
   Every file in src/ can see them, so nothing needs importing.
   Before your first store build, add a store id that never changes again:
     id: com.yourname.myapp #>
config:
  name: "{{app_name}}"
  version: "1.0.0"
  icon: @icon.png
  text_size: follow_phone
  splash:
    color: white
    logo: @splash.png
    time: 1 second
  screens:
    mobile: 0 to 600
    tablet: 600 to 1200
    desktop: 1200 to max
```

### src/counter.vi

```vi
<# The data and what can change it. No screens here. #>
count = 0
goal = 20

change(amount):
  count = count + amount
  if (count < 0):
    count = 0

start_over():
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

### src/theme.vi

```vi
<# The app's colours, in one place. Change one here and every screen follows. #>
violet = rgb(109, 74, 255)
violet_soft = rgb(237, 233, 255)
ink = rgb(28, 25, 46)
muted = rgb(124, 120, 145)
page = rgb(247, 246, 252)
track = rgb(230, 227, 243)
```

### src/components/progress_card.vi

```vi
<# The white card with the big number and a bar that fills up to the goal #>
progress_card:
  size: max, auto
  color: white
  shape: rounded
  space_inside: top bottom 28, left right 24
  space_between: 14
  arrange: center
  children:
    big_number
    caption
    bar
    status_line

  big_number:
    text: "{count}"
    text_style: 88, bold, violet

  caption:
    text: "taps today"
    text_style: 15, muted

  bar:
    size: max, auto
    arrange: row
    shape: rounded
    color: track
    children:
      bar_fill

    <# Its space_inside makes the bar 8 points tall #>
    bar_fill:
      size: progress(), auto
      space_inside: 4
      color: violet
      shape: rounded

  status_line:
    text: status()
    text_style: 15, semibold, ink
```

### src/components/round_button.vi

```vi
<# A round button that changes the count by `amount`.
   The big one (the + 1) is filled; the others are soft. #>
round_button(amount, size, filled):
  size: size
  color: violet if (filled) else violet_soft
  shape: circle
  arrange: center
  children:
    round_button_label(amount, filled)
  on_tap: change(amount)

round_button_label(amount, filled):
  text: "+{amount}" if (amount > 0) else "{amount}"
  text_style: 26 if (filled) else 18, bold, white if (filled) else violet
```

---

## Example 3: To-Do App

The **To-do** template. `src/tasks.vi` holds the list and everything that changes it; the screen is built from a header, an input bar, one card per task (`repeat: task in tasks`) and an empty state that shows when the list is empty.

```
src/main.vi
src/config.vi
src/tasks.vi
src/theme.vi
src/components/empty_state.vi
src/components/header.vi
src/components/input_bar.vi
src/components/task_row.vi
```

### src/main.vi

```vi
<# A to-do list.
   config.vi    app name, icon and splash screen
   theme.vi     colours
   tasks.vi     the list and the functions that change it
   components/  the pieces the screen is built from #>

main home:
  color: page
  space_inside: top 24, left right 20
  space_between: 20
  children:
    header
    input_bar
    task_list

  <# Scrolls when the list is longer than the screen #>
  task_list:
    size: auto, max
    arrange: scroll
    space_between: 10
    children:
      task_row(tasks) if (tasks.count > 0) else empty_state
```

### src/config.vi

```vi
<# App settings: name, version, launcher icon, splash screen and screen sizes.
   Every file in src/ can see them, so nothing needs importing.
   Before your first store build, add a store id that never changes again:
     id: com.yourname.myapp #>
config:
  name: "{{app_name}}"
  version: "1.0.0"
  icon: @icon.png
  text_size: follow_phone
  splash:
    color: white
    logo: @splash.png
    time: 1 second
  screens:
    mobile: 0 to 600
    tablet: 600 to 1200
    desktop: 1200 to max
```

### src/tasks.vi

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
  task.done = not task.done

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
  if (tasks.count == 0):
    return 0
  return done_count() * 100 / tasks.count

summary():
  if (tasks.count == 0):
    return "Nothing on the list"
  if (done_count() == tasks.count):
    return "All done. Time for a break!"
  return "{done_count()} of {tasks.count} done"
```

### src/theme.vi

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

### src/components/empty_state.vi

```vi
<# Shown when the list is empty #>
empty_state:
  size: max, auto
  space_inside: top 48
  space_between: 10
  arrange: center
  children:
    empty_badge
    empty_title
    empty_text

  empty_badge:
    size: 20
    shape: circle
    color: violet_soft
    arrange: center
    children:
      empty_icon

    empty_icon:
      icon: "check"
      text_style: 34, violet

  empty_title:
    text: "You're all clear"
    text_style: 20, bold, ink

  empty_text:
    text: "Add a task above to get started."
    text_style: 15, muted
```

### src/components/header.vi

```vi
<# Title, how much is done, and a bar that fills up #>
header:
  size: max, auto
  space_between: 6
  children:
    eyebrow
    title
    summary_line
    bar

  eyebrow:
    text: "TODAY"
    text_style: 13, bold, violet

  title:
    text: "My tasks"
    text_style: 32, bold, ink

  summary_line:
    text: summary()
    text_style: 15, muted

  bar:
    size: max, auto
    arrange: row
    shape: rounded
    color: track
    space_around: top 8
    children:
      bar_fill

    <# Its space_inside makes the bar 6 points tall #>
    bar_fill:
      size: progress(), auto
      space_inside: 3
      color: violet
      shape: rounded
```

### src/components/input_bar.vi

```vi
<# Add what was typed, then empty the field #>
add_from_input():
  add_task(new_task.text)
  new_task:
    text: ""

<# A white bar with a text field and a round + button #>
input_bar:
  size: max, auto
  color: white
  shape: rounded
  shadow: true
  arrange: row, center
  space_inside: 8
  space_between: 8
  children:
    new_task
    add_button

new_task:
  input: "Add a task…"
  size: max, auto
  on_submit: add_from_input()

add_button:
  size: 14
  shape: circle
  color: violet
  arrange: center
  on_tap: add_from_input()
  children:
    add_icon

  add_icon:
    icon: "plus"
    text_style: 26, white
```

### src/components/task_row.vi

```vi
<# One white card per task. repeat makes one for each task in the list. #>
task_row(tasks):
  repeat: task in tasks
  size: max, auto
  color: white
  shape: rounded
  shadow: true
  arrange: row, center
  space_between: 8
  space_inside: 10
  children:
    check(task)
    task_text(task)
    delete_button(task)
  on_swipe:
    left: delete_task(task)

check(task):
  icon: "check_circle_filled" if (task.done) else "circle_outline"
  space_inside: 10
  text_style: 26, violet if (task.done) else faint
  spoken: "Mark as not done" if (task.done) else "Mark as done"
  on_tap: toggle_task(task)

task_text(task):
  size: max, auto
  space_inside: top bottom 12
  text: task.text
  text_style: 17, "strikethrough" if (task.done) else "normal", muted if (task.done) else ink
  on_tap: toggle_task(task)

delete_button(task):
  icon: "close"
  space_inside: 12
  text_style: 20, faint
  spoken: "Delete task"
  on_tap: delete_task(task)
```

---

## Example 4: Tic-tac-toe

The **Tic-tac-toe** template. `src/game.vi` knows whose turn it is and the score; `src/components/board.vi` draws the 3 × 3 board with `repeat: 3, 3` and checks for a winner by reading the cells with `cell.at(x, y)`.

```
src/main.vi
src/config.vi
src/game.vi
src/theme.vi
src/components/board.vi
src/components/scoreboard.vi
```

### src/main.vi

```vi
<# Tic-tac-toe for two players on one phone.
   config.vi    app name, icon and splash screen
   theme.vi     colours
   game.vi      whose turn it is and the score
   components/  the board and the scoreboard #>

main home:
  color: page
  space_inside: top bottom 24, left right 20
  space_between: 20
  children:
    header
    scoreboard
    board
    status_line
    new_game_button

  header:
    size: max, auto
    space_between: 4
    children:
      eyebrow
      title

    eyebrow:
      text: "TWO PLAYERS"
      text_style: 13, bold, violet

    title:
      text: "Tic-tac-toe"
      text_style: 30, bold, ink

  status_line:
    size: max, auto
    text: status()
    text_style: 22, bold, ink
    arrange: center

  new_game_button:
    button: "New game"
    size: max, auto
    color: violet
    on_tap: new_game()
```

### src/config.vi

```vi
<# App settings: name, version, launcher icon, splash screen and screen sizes.
   Every file in src/ can see them, so nothing needs importing.
   Before your first store build, add a store id that never changes again:
     id: com.yourname.myapp #>
config:
  name: "{{app_name}}"
  version: "1.0.0"
  icon: @icon.png
  text_size: follow_phone
  splash:
    color: white
    logo: @splash.png
    time: 1 second
  screens:
    mobile: 0 to 600
    tablet: 600 to 1200
    desktop: 1200 to max
```

### src/game.vi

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

### src/theme.vi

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

### src/components/board.vi

```vi
<# The 3 × 3 board. Each cell is one copy of `cell` (repeat: 3, 3);
   board.at(x, y) finds one by column and row. #>
board:
  size: max, auto
  color: white
  shape: rounded
  shadow: true
  arrange: center
  space_inside: top bottom 14
  children:
    cell

cell:
  repeat: 3, 3
  size: 28
  color: cell_color
  shape: rounded
  text: ""
  text_style: 46, bold
  arrange: center
  space_around: 5
  on_tap: make_move(cell)

make_move(target):
  if (not game_over and target.text == ""):
    target:
      text: current_player
      text_style: violet if (current_player == "X") else coral
    check_winner()
    if (not game_over):
      next_turn()

<# Same mark three times in a line? #>
line(a, b, c):
  return a != "" and a == b and b == c

check_winner():
  A = cell.at(0, 0).text
  B = cell.at(1, 0).text
  C = cell.at(2, 0).text
  D = cell.at(0, 1).text
  E = cell.at(1, 1).text
  F = cell.at(2, 1).text
  G = cell.at(0, 2).text
  H = cell.at(1, 2).text
  I = cell.at(2, 2).text
  if (line(A, B, C) or line(A, D, G) or line(A, E, I)):
    finish(A)
  else if (line(D, E, F) or line(B, E, H) or line(C, E, G)):
    finish(E)
  else if (line(G, H, I) or line(C, F, I)):
    finish(I)
  else:
    all_filled = true
    for c in cell.children:
      if (c.text == ""):
        all_filled = false
    if (all_filled):
      finish("Draw")

new_game():
  for c in cell.children:
    c:
      text: ""
  current_player = "X"
  game_over = false
  winner = ""
```

### src/components/scoreboard.vi

```vi
<# Three small cards: X's wins, draws, O's wins.
   The card of the player whose turn it is lights up. #>
scoreboard:
  size: max, auto
  arrange: row, center
  space_between: 10
  children:
    score_card("X", x_wins, violet, violet_soft)
    score_card("Draws", draws, muted, white)
    score_card("O", o_wins, coral, coral_soft)

score_card(label, value, accent, glow):
  size: 30, auto
  color: glow if (label == current_player and not game_over) else white
  shape: rounded
  shadow: true
  arrange: center
  space_inside: top bottom 12
  children:
    score_value(value, accent)
    score_label(label)

score_value(value, accent):
  text: "{value}"
  text_style: 26, bold, accent

score_label(label):
  text: label
  text_style: 13, semibold, muted
```

---

## Example 5: Comet Glide

The **Comet Glide** template: an arcade game. Tap to push the comet up, gravity pulls it down, and gates of light slide in from the right. `src/play.vi` runs the game loop with `every(0.03, step())` and ends it with `stop(loop)`; everything is placed with `place: x, y`, `on_touch` reacts the moment a finger lands, and `on_hit` notices when the comet touches a pillar. The sky is 1.6 times as tall as it is wide, which is why heights are multiplied by `TALL`.

```
src/main.vi
src/config.vi
src/play.vi
src/theme.vi
src/world.vi
src/components/comet.vi
src/components/gates.vi
src/components/panels.vi
src/components/sky.vi
```

### src/main.vi

```vi
<# Comet Glide: tap to keep a comet in the air and weave it through
   gates of light. Each gate you pass is a point.
   config.vi    app name, icon and splash screen
   theme.vi     night-sky colours
   world.vi     what is in the game and where it is
   play.vi      the rules: tap, gravity, gates, score, crash
   components/  stars, the comet, the gates and the cards on top #>

main home:
  color: sky
  arrange: center
  children:
    field

  <# The playing area: the whole screen.
     Everything inside is placed with place: x, y. #>

  field:
    size: max, max
    arrange: column
    children:
      star(stars[0])
      star(stars[1])
      star(stars[2])
      star(stars[3])
      star(stars[4])
      star(stars[5])
      star(stars[6])
      star(stars[7])
      star(stars[8])
      star(stars[9])
      gate_top(gates[0])
      gate_bottom(gates[0])
      gate_top(gates[1])
      gate_bottom(gates[1])
      gate_top(gates[2])
      gate_bottom(gates[2])
      comet_parts
      score_display
      ready_card
      over_card
    <# The moment the comet's head overlaps any pillar, it crashes #>
    on_hit:
      comet_head, gate_top: hit()
      comet_head, gate_bottom: hit()
    on_touch: tap()
```

### src/config.vi

```vi
<# App settings: name, version, launcher icon, splash screen and screen sizes.
   Every file in src/ can see them, so nothing needs importing.
   Before your first store build, add a store id that never changes again:
     id: com.yourname.myapp #>
config:
  name: "{{app_name}}"
  version: "1.0.0"
  icon: @icon.png
  text_size: follow_phone
  splash:
    color: rgb(14, 16, 38)
    logo: @splash.png
    time: 1 second
  screens:
    mobile: 0 to 600
    tablet: 600 to 1200
    desktop: 1200 to max
```

### src/play.vi

```vi
<# The rules: tapping, falling, moving the gates, scoring and crashing. #>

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
  loop = every(0.03 seconds, step())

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

<# The comet touched a pillar (see on_hit in main.vi) #>
hit():
  if (state == "playing"):
    crash()

crash():
  stop(loop)
  state = "over"
  if (score > best):
    best = score
```

### src/theme.vi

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

### src/world.vi

```vi
<# Everything in the game world, and how to set it up again.
   Across: x goes from 0 (left) to 100 (right), as a % of the sky's width.
   Down:   y goes from 0 (top) to 100 (bottom), as a % of the sky's height.
   A size's width is a % of the sky's width and its height a % of the
   sky's height, so a pillar's height uses the same steps as y. #>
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
  return random(25, 76)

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

### src/components/comet.vi

```vi
<# The comet: a tail of fading sparks that follows where it just was,
   a soft glow, and a bright head. #>
<# It covers the whole sky (same size as the field), so its parts can use
   the same x and y as everything else. #>
comet_parts:
  size: 100, 100
  arrange: column
  place: 50, 50
  children:
    spark(trail[2], 9.5, 2.6, tail_3)
    spark(trail[1], 7, 3.4, tail_2)
    spark(trail[0], 4.5, 4.4, tail_1)
    comet_halo
    comet_head

spark(y, behind, size, tint):
  size: size
  color: tint
  shape: circle
  place: COMET_X - behind, y

comet_halo:
  size: 12
  color: comet_glow
  shape: circle
  place: COMET_X comet_y

comet_head:
  size: 6
  color: comet_core
  shape: circle
  place: COMET_X comet_y
```

### src/components/gates.vi

```vi
<# A gate is two pillars of light with an opening between them.
   The top pillar runs from above the screen (y = -40) down to the opening,
   the bottom one from the opening down below the screen (y = 140).
   A pillar's middle is halfway between its two ends. #>
gate_top(gate):
  size: GATE_WIDTH, gate.gap_y - GAP / 2 + 40
  color: gate_glow
  shape: rounded
  arrange: center
  place: gate.x, (gate.gap_y - GAP / 2 - 40) / 2
  children:
    pillar_core

gate_bottom(gate):
  size: GATE_WIDTH, 140 - gate.gap_y - GAP / 2
  color: gate_glow
  shape: rounded
  arrange: center
  place: gate.x, (140 + gate.gap_y + GAP / 2) / 2
  children:
    pillar_core

<# The bright line in the middle of each pillar #>
pillar_core:
  size: 30, max
  color: gate_core
  shape: rounded
```

### src/components/panels.vi

```vi
<# The score at the top while you play #>
score_display:
  visible: state == "playing"
  size: 40, auto
  text: "{score}"
  text_style: 48, bold, white
  arrange: center
  place: 50, 9

<# Before the first tap #>
ready_card:
  size: 80, auto
  place: 50, 25
  color: panel
  shape: rounded
  space_inside: top bottom 28
  space_between: 8
  arrange: center
  visible: state == "ready"
  children:
    game_title
    game_tagline
    tap_hint
    best_line

  game_title:
    text: "Comet Glide"
    text_style: 34, bold, white

  game_tagline:
    text: "Weave through the gates of light"
    text_style: 15, text_soft

  tap_hint:
    text: "Tap to fly"
    text_style: 18, bold, comet_core
    space_around: top 16

  best_line:
    text: "Best: {best}"
    text_style: 14, text_soft

<# After a crash #>
over_card:
  size: 80, auto
  place: 50, 25
  color: panel
  shape: rounded
  space_inside: top bottom 28
  space_between: 6
  arrange: center
  visible: state == "over"
  children:
    over_title
    over_score
    over_best
    over_hint

  over_title:
    text: "Comet down!"
    text_style: 28, bold, white

  over_score:
    text: "{score}"
    text_style: 64, bold, comet_core

  over_best:
    text: "New best!" if (score == best and score > 0) else "Best: {best}"
    text_style: 16, semibold, text_soft

  over_hint:
    text: "Tap to try again"
    text_style: 15, text_soft
    space_around: top 14
```

### src/components/sky.vi

```vi
<# A tiny star. Stars drift slowly left, behind everything else. #>
star(s):
  size: s.size
  color: star_light
  shape: circle
  place: s.x, s.y
```
