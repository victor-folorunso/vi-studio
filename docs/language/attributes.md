# Vi Container Attribute Reference

Attributes define how containers look and behave. No units - values are relative to the parent container by default.

---

## Attribute Syntax

```vi
<# Single attribute #>
attribute: value

<# "to" syntax - 2-element array #>
position: 10 to 90   <# creates [10, 90] - specifically for ranges #>

<# Comma syntax - any number of elements #>
margin: 5, 10, 15, 20
```

---

## Display & Visibility

**visibility**
- Type: `true` | `false`
- Default: `true`
- Controls whether the container is visible.

```vi
visibility: true   <# visible #>
visibility: false  <# hidden #>
```

---

## Layout & Sizing

**width**
- Type: number | `max`
- Default: `10`
- Width of the container. Must be specified unless the container is scrollable.

```vi
width: 100
width: max  <# fills parent width #>
```

**height**
- Type: number | `max` | `auto`
- Default: `auto`
- Height of the container. Required for fixed layouts (games, non-scrolling apps).

```vi
height: 50
height: max   <# fills parent height #>
height: auto  <# adjusts to content #>
```

**shape**
- Type: `square` | `circle` | `sqircle` | `cube`
- Default: `square`
- Shape of the container. `cube` is for 3D shapes.

```vi
shape: circle
shape: sqircle  <# rounded square: corners about a fifth of the shorter side, at most 28 #>
shape: cube     <# 3D shape #>
```

**position**
- Type: keyword | coordinates
- Keywords: `left`, `right`, `top`, `bottom`, `middle`
- Coordinates: `[X, Y]` or `[X, Y, Z]` - percentages 0-100, not pixels.

```vi
position: top
position: [50, 50]      <# center: 50% width, 50% height #>
position: [25, 75, 10]  <# 3D position #>
```

---

## Appearance

**color**
- Type: color name | `rgb()` | color with shade
- Background color of the container.

```vi
color: red
color: rgb(255, 0, 0)
color: blue[600]   <# shades 50 (lightest) to 900 (darkest); blue alone is blue[500], the iOS system blue #>
color: gray[100]
color: rgb(255, 255, 255, 0.5)   <# a 4th value from 0 to 1 makes it see-through #>
```

**background_image**
- Type: path (relative to project root)
- Background image for the container.

```vi
background_image: \\assets\\hero_image.png
background_image: \\assets\\textures\\wood.jpg
```

**background_image_blur**
- Type: number (0 to 1)
- Blur intensity for background image. 0 is no blur, 1 is fully blurred.

```vi
background_image_blur: 0.5
background_image_blur: 1
```

---

## Content

**text_content**
- Type: string: supports variable interpolation and multi-line.

```vi
text_content: "Hello World"
text_content: "Hello {user.name}"    <# variable interpolation #>
text_content: "Hello {{user.name}}"  <# literal: Hello {user.name} #>
text_content: "This text can span
               multiple lines in the editor"
```

### Text Styling: Two Syntaxes

**Method 1: Separate Attributes**
```vi
text_font: bold
text_font_size: 18
text_color: blue
```

**Method 2: Array Syntax**
```vi
text_content_style: [font: bold, font_size: 16]
text_content_style: [font: italic, color: blue]
text_content_style: [font: bold, font_size: 20, color: rgb(100, 100, 100)]
```

Both methods work and can be used interchangeably.

**text_content_font** (legacy - prefer `text_font`)
- Type: string - font name or size.

```vi
text_content_font: "16"
text_content_font: "Arial"
```

All font sizes, widths, and layouts are automatically responsive.

---

## Content Alignment & Padding

**Terminology:**
- **self** attributes - apply to the container itself
- **children** attributes - apply to child containers within the container

**align_self**
- Keywords: `center`, `centre`, `top`, `bottom`, `left`, `right`
- Alignment of the container within its parent.

```vi
align_self: centre
align_self: center       <# same as centre #>
align_self: bottom, right  <# positioned at bottom-right corner #>
```

**align_children**
- Keywords: `center`, `centre`, `left`, `right`, `top`, `bottom`
- Alignment of child containers within this container.

```vi
align_children: center
align_children: left
```

**self_padding_top, self_padding_bottom, self_padding_left, self_padding_right**
- Type: number
- Padding for specific sides of the container itself.

```vi
self_padding_top: 5
self_padding_bottom: 10
self_padding_left: 8
self_padding_right: 8
```

**children_padding**
- Type: number
- Spacing between child containers.

```vi
children_padding: 10
```

**children_padding_top, children_padding_bottom, children_padding_left, children_padding_right**
- Type: number
- Padding for specific sides of the children area.

```vi
children_padding_top: 5
children_padding_bottom: 10
```

**children_padding_color**
- Type: color name | `rgb()` | color with shade
- Color of the padding area for children.

```vi
children_padding_color: white
children_padding_color: rgb(240, 240, 240)
```

---

## Children Management

**children**
- Type: array of container names or function calls.

```vi
children: [header, body, footer]
children: [user_card(user1), user_card(user2)]
```

**Automatic rows**

Children stack from top to bottom, except that children placed next to each other in the list,
each with a set `width`, share a row when their widths add up to 100 or less:

```vi
input_bar:
  width: max
  children: [task_input, add_button]   <# 70 + 25 = 95, so they sit side by side #>

task_input:
  type: input
  width: 70

add_button:
  type: button
  width: 25
```

A child with no `width`, with `width: max`, with `repeat_by`, or with its own `align_self`
always takes a whole line.

**children_direction**
- Type: `row` | `column`
- Overrides the automatic layout: put all children in one row, or one column.

```vi
toolbar:
  children_direction: row
  children: [back, title, menu]
```

**Nested Children Definition:**

Children can be defined inline within the `children` array:

```vi
main main_screen:
  height: max
  width: max
  children: [
    header:
      height: 15
      color: blue,
    body:
      height: max
      children: [content],
    footer
  ]

footer:
  height: 10
  color: gray
```

**Scope Rules:**
- Containers defined inline within `children` arrays are locally scoped to that parent.
- They can be accessed by sibling containers at the same indent level within the same parent.
- They cannot be directly accessed by containers outside the parent hierarchy.
- To access a locally scoped container from outside: `parent_name.child_name`.
- Containers defined at the top level are globally accessible.

---

## Behavior

**scrollable**
- Type: `true` | `false`
- Default: `false`
- Makes the container scrollable. Scrollable containers always use `children` (plural), never `child`.

```vi
scrollable: true
```

**type**
- Options: `button` | `link` | `input` | `icon` | `search_bar` | `scroller`
- Defines the container's behavior and adds default attributes.

```vi
type: button
type: input
type: icon
type: search_bar
type: link
```

When a `type` is specified and has required attributes that are not supplied, the compiler will report an error.

**placeholder**
- Type: string
- Placeholder text for input containers. Used with `type: input` or `type: search_bar`.

```vi
type: input
placeholder: "Enter your name..."
```

**icon**
- Type: icon name
- Used with `type: icon`.

```vi
type: icon
icon: "check_circle"
icon: "trash"
icon: "plus"
```

**Supported Icons:**
`plus`, `add`, `trash`, `delete`, `check_circle`, `circle_outline`, `close`, `settings`, `home`, `back`, `forward`, `arrow_back`, `arrow_forward`, `search`, `menu`, `star`, `heart`, `share`, `edit`, `camera`, `image`, `info`, `warning`, `error`, `check`, `refresh`, `send`, `lock`, `person`, `notification`

**id**
- Type: unique identifier: string or number.
- Used for accessing container data across scopes.

```vi
id: unique_identifier
id: 123
id: "user_input_field"
```

---

## Spacing

**margin**
- Type: number | array
- Outer spacing around the container.

```vi
margin: 10              <# all sides #>
margin: [5, 10]         <# vertical, horizontal #>
margin: [5, 10, 5, 10]  <# top, right, bottom, left #>
```

---

## Event Listeners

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


## Sound and Video

**play(sound)** plays a sound once, start to finish. Several sounds can play at the same time, so a
jump sound and a point sound don't cut each other off. Put sound files in `assets/`:

```vi
jump():
  speed = -3
  play(\assets\jump.mp3)
```

**audio_content** shows a small player: a round play / pause button, a progress bar and the time.
`text_color` sets the button's colour.

```vi
podcast:
  width: 90
  audio_content: \assets\episode_1.mp3
  text_color: indigo
```

**video_content** shows a video with play controls. Without a `height` it is 16:9; with one, the
video fits inside that height.

```vi
trailer:
  width: max
  video_content: "https://example.com/trailer.mp4"
```

- Files: `\assets\name.mp3` (or .wav, .m4a, .mp4) from your project, or a web address in quotes.
- Sound and video work in the preview and in built apps. A program without a screen (`main`
  function) can't play sound.
