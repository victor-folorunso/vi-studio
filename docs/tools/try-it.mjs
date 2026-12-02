// Complete, runnable examples appended to lessons as a "Try it" section.
// Every one must compile on its own: compiler/tests/learn.test.ts checks them all.
// Containers used by only one parent are nested inside it (the house style).

export const TRY_IT = {
  'comments-and-names': [
    {
      title: 'Comments and snake_case names',
      code: `<# A greeting card.
   Comments are ignored by Vi. #>
main greeting_card:
  color: blue[50]
  align_children: center
  children: [greeting_text]

  <# names use snake_case #>
  greeting_text:
    text_content: "Hello from Vi!"
    text_font_size: 22
`,
    },
  ],
  containers: [
    {
      title: 'Containers inside containers',
      code: `main main_screen:
  color: gray[100]
  children: [header, body]

  header:
    height: 12
    color: purple[400]
    align_children: center
    children: [title]

    title:
      text_content: "Containers"
      text_color: white
      text_font_size: 20

  body:
    height: max
    align_children: center
    text_content: "Everything on screen is a container."
`,
    },
  ],
  types: [
    {
      title: 'Variable, function, container: told apart by = ( and :',
      code: `<# a variable: name = value #>
language = "Vi"

<# a function: name(): #>
describe(thing):
  return "{thing} is easy to learn"

<# a container: name: and attribute lines #>
main main_screen:
  align_children: center
  text_content: describe(language)
  text_font_size: 20
`,
    },
  ],
  data: [
    {
      title: 'Arrays and objects (a console program)',
      code: `numbers = [3, 1, 4, 1, 5]
user = {name: "Alice", age: 25}
tasks = [{text: "Write Vi", done: true}, {text: "Ship the app", done: false}]

main run():
  print("numbers:", numbers)
  print("first:", numbers[0], "how many:", length(numbers))
  numbers.add(9)
  print("after add(9):", numbers)
  print("{user.name} is {user.age}")
  for task in tasks:
    print(task.text, "- done" if (task.done) else "- to do")
`,
    },
  ],
  booleans: [
    {
      title: 'true, false and !',
      code: `main run():
  is_on = false
  print("start:", is_on)
  is_on = !is_on
  print("after !is_on:", is_on)
  print("5 > 3 is", 5 > 3)
  print("2 == 2 and 1 != 1 is", 2 == 2 and 1 != 1)
`,
    },
    {
      title: 'A light switch',
      code: `light_on = false

toggle():
  light_on = !light_on

main room:
  color: yellow[200] if (light_on) else gray[800]
  align_children: center
  children: [switch]

  switch:
    type: button
    width: 50
    text_content: "Turn off" if (light_on) else "Turn on"
    on_click: toggle()
`,
    },
  ],
  functions: [
    {
      title: 'Functions that return values',
      code: `square(n):
  return n * n

describe(n):
  return "{n} squared is {square(n)}"

main run():
  for n in range(1, 6):
    print(describe(n))
  print("A dice roll:", random(number in range(1, 7)))
`,
    },
  ],
  'control-flow': [
    {
      title: 'if, while and for',
      code: `main run():
  score = 72
  if (score >= 50):
    print("Pass with {score}")
  else:
    print("Try again")

  count = 3
  while (count > 0):
    print("Countdown: {count}")
    count = count - 1
  print("Lift off!")

  for fruit in ["apple", "banana", "cherry"]:
    print("I like {fruit}")
`,
    },
  ],
  'console-programs': [
    {
      title: 'A console program',
      code: `total = 0

main add_up():
  for n in range(1, 11):
    total = total + n
  print("1 + 2 + … + 10 =", total)
`,
    },
    {
      title: 'A times table',
      code: `row(n):
  line = ""
  for k in range(1, 6):
    line = line + "{n * k}  "
  return line

main tables():
  for n in range(1, 6):
    print(row(n))
`,
    },
  ],
  'main-container': [
    {
      title: 'A screen with header, body and footer',
      code: `main main_screen:
  children: [header, body, footer]

  header:
    height: 10
    color: blue[600]
    align_children: center
    text_content: "Header"
    text_color: white

  body:
    height: max
    align_children: center
    text_content: "The main container fills the screen."

  footer:
    height: 8
    color: gray[200]
    align_children: center
    text_content: "Footer"
`,
    },
  ],
  config: [
    {
      title: 'App name and a splash screen',
      code: `config:
  app_name: "Config demo"
  splash:
    color: blue[600]
    text_content: "Loading…"
    text_color: white
    duration: 1

main main_screen:
  align_children: center
  text_content: "The splash screen showed first."
`,
    },
  ],
  'repeat-by': [
    {
      title: 'A 3 × 3 grid',
      code: `main board:
  align_children: center
  children: [cell]

  cell:
    width: 30
    height: 30
    repeat_by: 3, 3
    shape: sqircle
    color: blue[300]
    align_children: center
    text_content: "{x}, {y}"
`,
    },
  ],
  'accessing-containers': [
    {
      title: 'Read one container from another',
      code: `say_hello():
  greeting:
    text_content: "Hello, {name_input.text_content}!"

main main_screen:
  children: [name_input, hello_button, greeting]

hello_button:
  type: button
  width: 40
  text_content: "Say hello"
  on_click: say_hello()

name_input:
  type: input
  placeholder: "Your name"
  width: 90

greeting:
  height: 10
  text_font_size: 20
  align_children: center
`,
    },
  ],
  scope: [
    {
      title: 'A private child, reached through its parent',
      code: `reveal():
  message:
    text_content: card.secret.text_content

main main_screen:
  children: [card, show_button, message]

card:
  height: 20
  color: purple[100]
  children: [secret]

  secret:
    text_content: "Nested containers belong to their parent"
    visibility: false

show_button:
  type: button
  width: 50
  text_content: "Reveal"
  on_click: reveal()

message:
  height: 10
  align_children: center
`,
    },
  ],
  'updating-the-display': [
    {
      title: 'Change the screen, wait, change it back',
      code: `flash():
  banner:
    color: green[400]
    text_content: "Saved!"
  wait_sec(1)
  banner:
    color: gray[200]
    text_content: "Tap the button"

main main_screen:
  children: [banner, save_button]

banner:
  height: 15
  color: gray[200]
  align_children: center
  text_content: "Tap the button"

save_button:
  type: button
  width: 40
  text_content: "Save"
  on_click: flash()
`,
    },
  ],
  'good-habits': [
    {
      title: 'Small named pieces, nested where they are used',
      code: `<# Shows one user's card #>
user_card(user):
  height: 12
  color: blue[50]
  text_content: "{user.name}, {user.age}"

alice = {name: "Alice", age: 25}
bob = {name: "Bob", age: 31}

main main_screen:
  children: [title, user_card(alice), user_card(bob)]

  title:
    height: 10
    text_content: "Team"
    text_font: bold
    text_font_size: 22
`,
    },
  ],
  'attr-basics': [
    {
      title: 'Attributes on a container',
      code: `main main_screen:
  align_children: center
  children: [badge]

  badge:
    width: 60
    height: 20
    shape: sqircle
    color: orange[300]
    align_children: center
    text_content: "attribute: value"
    text_font_size: 18
`,
    },
  ],
  'attr-layout': [
    {
      title: 'Width, height, shape and visibility',
      code: `main main_screen:
  align_children: center
  children: [wide, half, circle, hidden]

  wide:
    width: max
    height: 10
    color: blue[200]

  half:
    width: 50
    height: 10
    color: green[300]

  circle:
    width: 30
    height: 30
    shape: circle
    color: purple[300]

  hidden:
    height: 10
    color: red[400]
    visibility: false
`,
    },
  ],
  'attr-appearance': [
    {
      title: 'Colours, shades and rgb()',
      code: `main main_screen:
  children: [light, medium, dark, custom]

  light:
    height: 15
    color: blue[100]
    text_content: "blue[100]"

  medium:
    height: 15
    color: blue[400]
    text_content: "blue[400]"

  dark:
    height: 15
    color: blue[800]
    text_content: "blue[800]"
    text_color: white

  custom:
    height: 15
    color: rgb(255, 128, 0)
    text_content: "rgb(255, 128, 0)"
`,
    },
  ],
  'attr-text': [
    {
      title: 'Text and text styles',
      code: `name = "Vi"

main main_screen:
  children: [big, styled, mixed]

  big:
    height: 15
    text_content: "Hello {name}"
    text_font: bold
    text_font_size: 28

  styled:
    height: 10
    text_content: "Blue italic"
    text_content_style: [font: italic, color: blue]

  mixed:
    height: 10
    text_content: "Gray and small"
    text_color: gray[600]
    text_font_size: 12
`,
    },
  ],
  'attr-alignment': [
    {
      title: 'Alignment and padding',
      code: `main main_screen:
  children_padding: 8
  children: [centred, corner]

  centred:
    height: 30
    color: gray[200]
    align_children: center
    text_content: "align_children: center"

  corner:
    height: 30
    color: gray[300]
    children: [dot]

    dot:
      width: 15
      height: 15
      shape: circle
      color: red[400]
      align_self: bottom, right
`,
    },
  ],
  'attr-children': [
    {
      title: 'Rows from widths, and children_direction',
      code: `main main_screen:
  children: [two_up, toolbar]

  two_up:
    height: 20
    children: [left_half, right_half]

    left_half:
      width: 50
      height: 20
      color: blue[200]

    right_half:
      width: 50
      height: 20
      color: green[200]

  toolbar:
    height: 10
    color: gray[200]
    children_direction: row
    children: [back, title]

    back:
      type: icon
      icon: "arrow_back"

    title:
      text_content: "children_direction: row"
`,
    },
  ],
  'attr-behavior': [
    {
      title: 'Button, input, icon and scrolling',
      code: `count = 0

tap():
  count = count + 1

main main_screen:
  scrollable: true
  children: [field, tap_button, star]

  field:
    type: input
    placeholder: "Type here..."
    width: 90

  tap_button:
    type: button
    width: 50
    text_content: "Tapped {count} times"
    on_click: tap()

  star:
    type: icon
    icon: "star"
    icon_size: 48
    color: yellow[700]
`,
    },
  ],
  'attr-events': [
    {
      title: 'Click, long press and swipe',
      code: `message = "Tap, hold or swipe the box"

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
`,
    },
  ],
  timers: [
    {
      title: 'A ball that falls and bounces (tap to drop it)',
      code: `y = 10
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
`,
    },
  ],
};
