# Example: Comet Glide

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

## main.vi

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
    color: rgb(14, 16, 38)
    logo: \assets\splash.png
    duration: 1
  screens:
    mobile: 0 to 600
    tablet: 600 to 1200
    desktop: 1200 to max
```

## play.vi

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

## theme.vi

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

## world.vi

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

## components/comet.vi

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

## components/gates.vi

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

## components/panels.vi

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

## components/sky.vi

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
