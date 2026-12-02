# Conditions and loops

## Conditionals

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

## Inline Ternary Operator

```vi
value = true_value if (condition) else false_value
status = "online" if (user.active) else "offline"
color = green[600] if (task.done) else gray[200]
```

## Loops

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

## Try it

Press **Try it** to run an example in the phone, then change it.

### if, while and for

```vi
main run():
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
```
