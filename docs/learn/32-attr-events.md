# Events

**event_listeners**
- Type: array of event-action pairs.

```vi
event_listeners: [
  on_click: function_name(),
  on_long_press: [function1(), function2()],
  on_swipe_down: action,
  on_swipe_left: action,
  on_swipe_right: action,
  on_swipe_up: action
]
```

**Inline Syntax:**
```vi
container:
  on_click: do_something()
  on_swipe_left: delete_item()
  on_long_press: show_menu()
```

**on_touch** runs as soon as a finger lands, without waiting for it to lift and without the
dimming that `on_click` shows. Use it for games:

```vi
sky:
  on_touch: jump()
```

**Collision Events (games/animations):**
```vi
event_listeners: [
  on_collide: [
    [object1, object2]: [action1(), action2()],
    [object3, object4]: [action3()]
  ]
]
```

`on_collide` takes a list of `[a, b]: action` pairs. The action runs **the moment** a container
named `a` starts to overlap one named `b` on the screen. It runs once per touch: the two must move
apart before the same pair can fire again. Put it on any container, usually the playing area:

```vi
field:
  on_collide: [
    [ball, wall]: bounce(),
    [ball, goal]: [add_point(), play(\assets\cheer.mp3)]
  ]
```

- Every copy counts. If `wall` is drawn three times (a component used three times, or `repeat_by`),
  touching any of them fires.
- `a` and `b` are container names, a path like `field.wall`, or a container you reached with
  `x.id(...)`. A container's own children are part of it.
- Hidden containers (`visibility: false`) never collide.
- Collisions use the rectangles you see on screen (round shapes count as their square).
- It checks about 30 times a second, which suits games that move things with `every()`.

**Available Events:**
- `on_click` - Single tap/click
- `on_long_press` - Press and hold
- `on_touch` - The moment a finger touches it, with no tap highlight (games: tap to jump)
- `on_swipe_left`, `on_swipe_right`, `on_swipe_up`, `on_swipe_down` - Swipe gestures
- `on_collide` - When objects collide (for games/animations)

## Try it

Press **Try it** to run an example in the phone, then change it.

### Click, long press and swipe

```vi
message = "Tap, hold or swipe the box"

said(text):
  message = text

main main_screen:
  align_children: center
  children: [pad, status]

  pad:
    width: 70
    height: 30
    shape: sqircle
    color: purple[200]
    on_click: said("Tapped")
    on_long_press: said("Held")
    on_swipe_left: said("Swiped left")
    on_swipe_right: said("Swiped right")

  status:
    height: 10
    text_content: message
```
