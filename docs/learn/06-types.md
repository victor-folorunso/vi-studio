# Types and inference

Vi uses context-based type inference. Types are never declared explicitly - the compiler determines whether something is a function, container, or variable based on how it is used.

## How Vi Determines Types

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

## Parameterized Containers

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

## Try it

Press **Try it** to run an example in the phone, then change it.

### Variable, function, container: told apart by = ( and :

```vi
<# a variable: name = value #>
language = "Vi"

<# a function: name(): #>
describe(thing):
  return "{thing} is easy to learn"

<# a container: name: and attribute lines #>
main main_screen:
  align_children: center
  text_content: describe(language)
  text_font_size: 20
```
