# Vi Language Reference

---

## Overview

Vi is a declarative, compiler-powered cross-platform app development language designed for simplicity and expressiveness. Write once in Vi, compile to responsive apps that adapt to mobile, tablet, and desktop screens.

**Philosophy:** Everything is possible - the language adapts to your intent through intelligent interpretation.

**Workflow:** `.vi` file -> Vi Compiler -> Platform-specific app (web, mobile, desktop)

---

## Comments

Multi-line and single-line comments use the same syntax:

```vi
<# 
  This is a multi-line comment.
  It can span multiple lines.
#>

<# This is a single-line comment #>
```

---

## Naming Conventions

Vi follows Python-style naming conventions:
- **snake_case** for variables, functions, and container names
- **lowercase** for built-in keywords

Examples: `main_screen`, `task_list`, `add_task()`, `user_profile`

---

## Core Concept: Containers

Everything in Vi is a container. Containers are the building blocks of your UI and are styled using attributes (key-value pairs).

### Basic Container Syntax

```vi
container_name:
  attribute1: value1
  attribute2: value2
  attribute3: value3
```

### Nested Containers (Parent-Child Relationships)

```vi
parent_container:
  color: blue
  children: [child1, child2]

child1:
  color: red
  height: 50

child2:
  color: green
  width: 100
```

**Key Concepts:**
- Children inherit certain properties from parents (unless explicitly overridden).
- By default, a child cannot be wider or taller than its parent when the parent has a definite size.
- All inherited styles pass down from one generation to the next until explicitly overridden.

### Multiple Containers with the Same Style

Use commas to apply the same styling to multiple containers:

```vi
container1, container2, container3:
  color: red
  shape: square
  height: 100
  width: 100
```

---

## Type System and Inference

Vi uses context-based type inference. Types are never declared explicitly - the compiler determines whether something is a function, container, or variable based on how it is used.

### How Vi Determines Types

**Containers** - styled with attributes or used in `children` arrays:
```vi
main_screen:
  children: [header, body]

header:
  color: blue
```

**Functions** - contain logic, perform actions, may return values:
```vi
add_task(text):
  items.add({ id: 1, text: text, done: false })

get_color(task):
  if (task.done):
    return green
  else:
    return gray
```

**Variables** - assigned values directly:
```vi
current_player = "X"
game_over = false
items = [1, 2, 3]
```

### Parameterized Containers

Functions can act as containers when called from a `children` array. Define the function with container styling - when called in `children`, the codegen treats it as a widget-generating function.

```vi
<# Defined as a function #>
user_card(user):
  color: white
  text_content: user.name
  height: 50

<# Used as a widget in children #>
main_screen:
  children: [user_card(john), user_card(sarah)]
```

---

## Data Structures

### Arrays (Lists)

```vi
my_list = [item1, item2, item3]
numbers = [1, 2, 3, 4, 5]

<# Accessing elements #>
first_item = my_list[0]
second_number = numbers[1]
```

### Implicit Arrays

Arrays can be created without brackets using commas:

```vi
<# These are equivalent #>
numbers = [1, 2, 3, 4]
numbers = 1, 2, 3, 4

<# Works with attributes too #>
margin: 10, 20, 30, 40
```

### Objects (Dictionaries)

```vi
user = { 
  name: "Alice", 
  age: 25, 
  active: true 
}

<# Accessing properties #>
user_name = user.name

<# Modifying properties #>
user.age = 26
```

### Array of Objects

```vi
items = [
  { id: 1, text: "Task one", done: false },
  { id: 2, text: "Task two", done: true },
  { id: 3, text: "Task three", done: false }
]
```

### Array Methods

```vi
items.add(new_item)          <# add to array #>
items.remove(target_item)    <# remove from array #>
index = items.index(target)  <# get index of item #>
item = items[0]              <# get item by index #>
count = length(items)        <# get length #>
```

### KVPair Syntax in Arrays

Arrays can contain key-value pairs for inline attribute lists:

```vi
styles = [
  font: bold,
  size: 16,
  color: blue
]
```

---

## Boolean Operations

```vi
<# Toggle boolean #>
value = !value
task.done = !task.done

<# Comparisons #>
if (x > 10):
  action

if (user.age >= 18):
  allow_access()
```

---

## Functions

### User-Defined Functions

```vi
function_name():
  code_statements

function_with_params(param1, param2):
  result = param1 + param2
  return result
```

Calling functions:
```vi
function_name()
result = function_with_params(10, 20)
```

### Nested Functions

Functions can be defined inside other functions:

```vi
outer_function():
  x = 10
  
  inner_function(y):
    return x + y
  
  result = inner_function(5)
  return result
```

### Built-in Functions

- `visit(url)` - Open URL in default browser
- `wait_sec(seconds)` - Delay execution (makes the function async)
- `random(number in range(min, max))` - Generate random number
- `length(array)` - Get array length
- `go_to(screen_name)` - Navigate to another screen
- `go_back()` - Navigate back to previous screen
- `print(value, ...)` - Write a line to the console / Output panel
- `every(seconds, action)` - Run an action again and again (a clock, a game loop); gives back a timer
- `stop(timer)` - Stop a timer that `every()` started

```vi
visit("https://example.com")
wait_sec(3)
random_number = random(number in range(1, 100))
array_size = length(my_list)
go_to(settings_screen)
go_back()
timer = every(0.5, blink())
stop(timer)
```

---

## Control Flow

### Conditionals

```vi
<# Parentheses are optional #>
if condition:
  action

if (user.age > 18):
  show_content = true

if (condition):
  action1
else:
  action2

if (score > 90):
  grade = "A"
else if (score > 80):
  grade = "B"
else:
  grade = "C"
```

### Inline Ternary Operator

```vi
value = true_value if (condition) else false_value
status = "online" if (user.active) else "offline"
color = green[600] if (task.done) else gray[200]
```

### Loops

**For Loop:**
```vi
for item in array:
  action

for user in users:
  display(user.name)

for cell in grid.children:
  cell:
    color: blue
```

**While Loop:**
```vi
while (condition):
  action

while (count < 10):
  count = count + 1
```

---

## The Main Container

Every Vi app has a **main container** - the entry point parsed first.

```vi
main container_name:
  height: max
  width: max
  children: [header, body, footer]
```

**Rules:**
- Defined using the `main` keyword followed by the container name.
- Must be in a `main.vi` file.
- All other containers are drawn directly or indirectly inside the main container.
- Auxiliary containers and functions are imported using the `import` keyword.

---

## Importing

### File Imports

```vi
<# Import specific containers/functions #>
from file.vi import container_name
from file.vi import function_name

<# Import everything #>
from file.vi import *

<# Import entire file #>
import file.vi
```

### URL Imports

Vi supports importing directly from URLs:

```vi
from "https://example.com/components.vi" import button_component
import "https://example.com/utils.vi"
```

All local import paths are relative to the project root directory.

### Splitting an app into files

Real apps keep each job in its own file: `config.vi` for the settings, a data file for the
variables and the functions that change them, `theme.vi` for colours, and one file per piece of
the screen in `components/`. `main.vi` imports them and puts the screen together. See
[more.md](more.md#projects-with-several-files) and the templates in [examples.md](examples.md).

---

## The Config Block

The `config` block is a special container for app-wide configuration:

```vi
config:
  app_name: "My App"
  icon: \\assets\\icon.png
  
  splash:
    color: blue
    logo: \\assets\\logo.png
    image: \\assets\\splash_bg.png
    duration: 3
    text_content: "Loading..."
  
  screens:
    mobile: 0 to 600
    tablet: 600 to 1200
    desktop: 1200 to max
```

### Config Attributes

- **app_name** - Application name.
- **icon** - Path to app icon (used for launcher icon generation).
- **splash** - Splash screen configuration:
  - `color` - Background color
  - `logo` - Logo image
  - `image` - Full background image
  - `duration` - How long to show splash (seconds)
  - `text_content` - Text to display
- **screens** - Responsive breakpoints. Defines boolean getters usable in code:
  ```vi
  if (mobile):
    layout = compact_layout
  if (desktop):
    layout = wide_layout
  ```

**Accessing Config Values:**
```vi
title:
  text_content: config.app_name
```

**Where it goes:** keep the `config:` block in its own file, `config.vi`, and bring it in from
`main.vi` with `import config.vi`. New projects start this way. A config in an imported file is the
app's config; when main.vi has one too, the two are merged and main.vi's values win.

**Store builds** use two more keys: `id:` (the store id, like `com.yourname.app`; made from the
name when missing, never change it after publishing) and `version:` (like `"1.2.0"`; build
numbers are automatic).

---

## Container Attributes

Attributes define how containers look and behave. For the complete attribute reference, see [attributes.md](attributes.md).

### Attribute Syntax

```vi
<# Single attribute #>
attribute: value

<# "to" syntax - 2-element array #>
position: 10 to 90   <# creates [10, 90] - specifically for ranges #>

<# Comma syntax - any number of elements #>
margin: 5, 10, 15, 20
```

---

## The repeat_by Attribute

Dynamically generate multiple containers without explicitly creating each one.

**Type:** `int, int` (2D grid) or `int, int, int` (3D grid)

```vi
container:
  repeat_by: 4, 4  <# creates 4x4 grid = 16 containers #>

container:
  repeat_by: 3, 3, 2  <# creates 3x3x2 = 18 containers in 3D #>
```

### Magic Variable: repeat_by.index

When using `repeat_by`, the variable `repeat_by.index` holds the current iteration index (0-based):

```vi
task_list:
  repeat_by: 1, length(items)
  item: items[repeat_by.index]
  text_content: item.name
```

### Accessing Generated Children

Generated containers are named `parent_name_XnYm` (or `_XnYmZp` for 3D), where n, m, and p are the indices:

```vi
screen:
  repeat_by: 4, 4

change_color():
  screen.children.X1Y1:
    color: red
  screen.children.X2Y3:
    color: blue
```

### Styling with repeat_by

Style the repeated container directly, then place it inside a parent - the grid is created automatically:

```vi
grid_box:
  repeat_by: 3, 3
  width: 18
  height: 18
  color: rgb(230, 230, 240)
  shape: sqircle
  align_children: center
  text_content: ""
```

---

## Accessing Data Across Containers

### Using id for Cross-Container Access

```vi
text_input:
  type: input
  id: user_input_123

add_button:
  type: button
  on_click: process(text_input.id(user_input_123).text_content)
```

### Simplified Access (Same Scope)

When both containers are in the same parent at the same level:

```vi
submit_button:
  on_click: process(text_input.text_content)
```

### Accessing Nested Private Containers

If a container is locally scoped, access it relative to its public parent:

```vi
public_parent:
  children: [private_child]
  
  private_child:
    text_content: "Secret"

<# Access from outside #>
other_container:
  on_click: display(public_parent.private_child.text_content)
```

---

## Scoping Rules

### Local Scope

Containers defined inside another container are locally scoped to that parent:

```vi
parent:
  children: [local_child]
  
  local_child:
    color: red
```

- Locally scoped containers can be directly accessed by siblings (same indent level within the same parent).
- They cannot be directly accessed by containers in a different scope.
- They can be accessed from outside via: `parent.local_child`.

### Global Scope

Top-level containers and functions are globally accessible:

```vi
global_container:
  color: blue

main_screen:
  children: [global_container]
```

---

## Updating the Display

Vi automatically redraws containers when their properties change:

```vi
button:
  on_click: change_background()

change_background():
  main_screen:
    color: blue
```

### Manual Delay

Use `wait_sec()` to delay actions. This makes the function async:

```vi
show_message():
  message:
    visibility: true
  wait_sec(3)
  message:
    visibility: false
```

---

## Memory Management

Apps built with Vi use minimal memory. Containers not currently visible are removed from memory and redrawn only when needed.

---

## Project Structure Rules

- All asset paths are relative to the project root (e.g., `\\assets\\logo.png`).
- Import paths are relative to the project root (e.g., `from lib\\functions.vi import *`).

---

## Error Handling

The Vi compiler reports errors when it cannot interpret your code or when structural issues occur.

**Scope Errors:** Accessing non-existent containers or referencing private containers incorrectly.

**Layout Errors:** Invalid dimension values or missing required dimensions.

**Attribute Errors:** Missing required attributes for a specified `type`, or invalid attribute values.

**Path Errors:** Incorrect asset or import paths (must be relative to project root).

**Structural Errors:** Missing `main` container in `main.vi` or circular dependencies.

When the compiler is uncertain about your intent, it reports an error with context rather than making assumptions. Add comments to clarify intent when needed.

---

# Philosophy: Everything is Possible

Vi is intentionally flexible. The same syntax can mean different things based on context:
- Containers can look like functions: `user_card(data)`
- Functions can return values or modify state - context determines behavior
- Data types are inferred: numbers, strings, booleans, arrays, objects
- Scope is flexible: variables bubble up until they are found

When in doubt, add a comment to clarify:

```vi
<# This function creates a widget for displaying user info #>
user_profile(user):
  text_content: user.name
  color: green if (user.active) else gray
```

---

# Best Practices

1. **Use descriptive names** - `task_list` not `tl`
2. **Comment complex logic** - help the compiler understand your intent
3. **Keep functions small** - one responsibility per function
4. **Group related containers** - organize by feature
5. **Use parameterized containers for reuse** - instead of copy-pasting container definitions
6. **Leverage repeat_by** - instead of manually creating repeated elements
7. **Explicit is better than implicit** - when uncertain, be verbose
8. **Consistent paths** - always use paths relative to project root

---

# Language Keywords Summary

### Container Keywords
- `main` - Define main entry container
- `children` - Array of child containers
- `repeat_by` - Generate multiple containers
- `repeat_by.index` - Current iteration index
- `config` - App configuration block

### Control Flow
- `if`, `else`, `else if` - Conditionals
- `for`, `in` - Loops
- `while` - While loops
- `return` - Return value from function

### Built-in Functions
- `visit(url)` - Navigate to URL
- `play(sound)` - Play a sound once (`play(\assets\jump.mp3)`)
- `wait_sec(n)` - Delay execution
- `random(number in range(min, max))` - Generate random number
- `length(array)` - Get array length
- `go_to(screen)` - Navigate to screen
- `go_back()` - Navigate back
- `print(value, …)` - Write a line to the console
- `every(seconds, action)` - Repeat an action (timers, game loops)
- `stop(timer)` - Stop a timer from `every()`
- `rgb(r, g, b)`, `rgb(r, g, b, opacity)` - A colour, optionally see-through

### Array Methods
- `array.add(item)` - Add item to array
- `array.remove(item)` - Remove item from array
- `array.index(item)` - Get index of item
- `array[n]` - Access item by index

### Event Keywords
- `on_click` - Single tap/click
- `on_long_press` - Press and hold
- `on_touch` - The moment a finger lands (games)
- `on_swipe_left`, `on_swipe_right`, `on_swipe_up`, `on_swipe_down` - Swipe gestures
- `on_collide` - Collision detection

### Special Values
- `max` - Fill parent dimension
- `auto` - Automatic dimension based on content
- `true`, `false` - Boolean values
- `center`, `centre` - Center alignment

### Import Keywords
- `from` - Import from file or URL
- `import` - Import entire file
- `*` - Import everything
- `import config.vi` - The usual way to bring in the app's settings

---

# Quick Reference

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

---

**Vi - Everything is possible.**
