# Programs without a screen

Not every program draws a screen. Vi is also a normal language for calculations, data
and small tools. Mark a **function** with `main` instead of a container, and Vi runs it
once as a *console program*: no screen, just what it prints.

```vi
main hello():
  print("Hello from a console program")
```

- `print(value, …)` writes one line. Several values are joined with spaces: `print("Total:", total)`.
- The main function takes no parameters. It can call your other functions, use variables,
  loops and `wait_sec()`.
- In Vi Studio the phone shows a **Console** screen with everything printed, and a
  **Run again** button. On a real phone (Expo Go) you see the same console screen.
- A file can have both a `main` container and a `main` function. Then the app shows the
  screen and runs the function once when it starts (handy for setting things up).

`print()` works in apps too: the lines go to the **Output** panel.

## Try it

Press **Try it** to run an example in the phone, then change it.

### A console program

```vi
total = 0

main add_up():
  for n in range(1, 11):
    total = total + n
  print("1 + 2 + … + 10 =", total)
```

### A times table

```vi
row(n):
  line = ""
  for k in range(1, 6):
    line = line + "{n * k}  "
  return line

main tables():
  for n in range(1, 6):
    print(row(n))
```
