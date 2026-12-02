# Booleans and comparisons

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

## Try it

Press **Try it** to run an example in the phone, then change it.

### true, false and !

```vi
main run():
  is_on = false
  print("start:", is_on)
  is_on = !is_on
  print("after !is_on:", is_on)
  print("5 > 3 is", 5 > 3)
  print("2 == 2 and 1 != 1 is", 2 == 2 and 1 != 1)
```

### A light switch

```vi
light_on = false

toggle():
  light_on = !light_on

main room:
  color: yellow[200] if (light_on) else gray[800]
  align_children: center
  children: [switch]

  switch:
    type: button
    width: 50
    text_content: "Turn off" if (light_on) else "Turn on"
    on_click: toggle()
```
