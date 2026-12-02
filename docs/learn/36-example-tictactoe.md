# Example: tic-tac-toe

The **Tic-tac-toe** template. `game.vi` knows whose turn it is and the score; `components/board.vi` draws the 3 × 3 board with `repeat_by: 3, 3` and checks for a winner by reading the cells `cell.X0Y0` … `cell.X2Y2`.

```
main.vi
config.vi
game.vi
theme.vi
components/board.vi
components/scoreboard.vi
```

## main.vi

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

## game.vi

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

## theme.vi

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

## components/board.vi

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

## components/scoreboard.vi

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
