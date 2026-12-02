# Data: arrays and objects

## Arrays (Lists)

```vi
my_list = [item1, item2, item3]
numbers = [1, 2, 3, 4, 5]

<# Accessing elements #>
first_item = my_list[0]
second_number = numbers[1]
```

## Implicit Arrays

Arrays can be created without brackets using commas:

```vi
<# These are equivalent #>
numbers = [1, 2, 3, 4]
numbers = 1, 2, 3, 4

<# Works with attributes too #>
margin: 10, 20, 30, 40
```

## Objects (Dictionaries)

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

## Array of Objects

```vi
items = [
  { id: 1, text: "Task one", done: false },
  { id: 2, text: "Task two", done: true },
  { id: 3, text: "Task three", done: false }
]
```

## Array Methods

```vi
items.add(new_item)          <# add to array #>
items.remove(target_item)    <# remove from array #>
index = items.index(target)  <# get index of item #>
item = items[0]              <# get item by index #>
count = length(items)        <# get length #>
```

## KVPair Syntax in Arrays

Arrays can contain key-value pairs for inline attribute lists:

```vi
styles = [
  font: bold,
  size: 16,
  color: blue
]
```

## Try it

Press **Try it** to run an example in the phone, then change it.

### Arrays and objects (a console program)

```vi
numbers = [3, 1, 4, 1, 5]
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
```
