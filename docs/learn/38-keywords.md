# Keywords

## Container Keywords
- `main` - Define main entry container
- `children` - Array of child containers
- `repeat_by` - Generate multiple containers
- `repeat_by.index` - Current iteration index
- `config` - App configuration block

## Control Flow
- `if`, `else`, `else if` - Conditionals
- `for`, `in` - Loops
- `while` - While loops
- `return` - Return value from function

## Built-in Functions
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

## Array Methods
- `array.add(item)` - Add item to array
- `array.remove(item)` - Remove item from array
- `array.index(item)` - Get index of item
- `array[n]` - Access item by index

## Event Keywords
- `on_click` - Single tap/click
- `on_long_press` - Press and hold
- `on_touch` - The moment a finger lands (games)
- `on_swipe_left`, `on_swipe_right`, `on_swipe_up`, `on_swipe_down` - Swipe gestures
- `on_collide` - Collision detection

## Special Values
- `max` - Fill parent dimension
- `auto` - Automatic dimension based on content
- `true`, `false` - Boolean values
- `center`, `centre` - Center alignment

## Import Keywords
- `from` - Import from file or URL
- `import` - Import entire file
- `*` - Import everything
- `import config.vi` - The usual way to bring in the app's settings
