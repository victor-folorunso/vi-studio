# Example: counter

The **Counter** template: the counter from *Your first app*, grown into a small app. The count and its functions live in `counter.vi`, the colours in `theme.vi`, and each piece of the screen in `components/`. `main.vi` only puts the pieces together. Two spaces with `height: max` share the free room, so the card floats in the middle and the buttons sit near your thumb.

```
main.vi
config.vi
counter.vi
theme.vi
components/progress_card.vi
components/round_button.vi
```

## main.vi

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

## counter.vi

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

## theme.vi

```vi
<# The app's colours, in one place. Change one here and every screen follows. #>
violet = rgb(109, 74, 255)
violet_soft = rgb(237, 233, 255)
ink = rgb(28, 25, 46)
muted = rgb(124, 120, 145)
page = rgb(247, 246, 252)
track = rgb(230, 227, 243)
```

## components/progress_card.vi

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

## components/round_button.vi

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
