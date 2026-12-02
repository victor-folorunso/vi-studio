# Functions

## User-Defined Functions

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

## Nested Functions

Functions can be defined inside other functions:

```vi
outer_function():
  x = 10
  
  inner_function(y):
    return x + y
  
  result = inner_function(5)
  return result
```

## Built-in Functions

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

## Try it

Press **Try it** to run an example in the phone, then change it.

### Functions that return values

```vi
square(n):
  return n * n

describe(n):
  return "{n} squared is {square(n)}"

main run():
  for n in range(1, 6):
    print(describe(n))
  print("A dice roll:", random(number in range(1, 7)))
```
