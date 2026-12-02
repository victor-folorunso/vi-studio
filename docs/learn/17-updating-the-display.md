# Changing the screen

Vi automatically redraws containers when their properties change:

```vi
button:
  on_click: change_background()

change_background():
  main_screen:
    color: blue
```

## Manual Delay

Use `wait_sec()` to delay actions. This makes the function async:

```vi
show_message():
  message:
    visibility: true
  wait_sec(3)
  message:
    visibility: false
```

## Try it

Press **Try it** to run an example in the phone, then change it.

### Change the screen, wait, change it back

```vi
flash():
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
```
