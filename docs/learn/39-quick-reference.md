# Quick reference

**Basic Container:**
```vi
container_name:
  width: 100
  height: 50
  color: blue
  children: [child1, child2]
```

**Parameterized Container:**
```vi
card(data):
  text_content: data.title
  color: data.color
  height: 50
```

**Function:**
```vi
process_data(input):
  result = input * 2
  return result
```

**Conditional:**
```vi
if (condition):
  action
else:
  other_action
```

**Loops:**
```vi
for item in array:
  display(item)

while (count < 10):
  count = count + 1
```

**Event Handler:**
```vi
button:
  on_click: handle_click()
  on_long_press: show_menu()
  on_swipe_left: delete()
```

**repeat_by:**
```vi
grid:
  repeat_by: 4, 4
  width: 25
  height: 25
```

**A project in files:**
```vi
<# main.vi #>
import config.vi
from theme.vi import *
from components/header.vi import header

main home:
  color: page
  children: [header]
```

**A game loop:**
```vi
start():
  loop = every(0.03, step())

game_over():
  stop(loop)
```

**Vi - Everything is possible.**
