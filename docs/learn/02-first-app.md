# Your first app

Here is a complete app: a counter with a header and a round + button. Copy it into main.vi and watch the phone update. Notice the three parts: data at the top, a function that changes the data, and containers that draw the screen. (Real projects split these parts into files; the lesson **Imports** shows how.)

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
