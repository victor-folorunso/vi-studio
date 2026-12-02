# Timers and games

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

## Try it

Press **Try it** to run an example in the phone, then change it.

### A ball that falls and bounces (tap to drop it)

```vi
y = 10
speed = 0
loop = 0

step():
  speed = speed + 0.4
  y = y + speed
  if (y > 90):
    y = 90
    speed = -speed * 0.8

drop():
  y = 10
  speed = 0
  stop(loop)
  loop = every(0.03, step())

main sky:
  color: rgb(14, 16, 38)
  on_touch: drop()
  children: [field]

  field:
    width: max
    height: 150
    children_direction: column
    children: [ball, hint]

    ball:
      width: 12
      height: 12
      shape: circle
      color: rgb(255, 221, 120)
      position: [50, y]

    hint:
      width: 80
      position: [50, 5]
      align_children: center
      text_content: "Tap to drop the ball"
      text_color: white
```
