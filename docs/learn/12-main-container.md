# The main container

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

## Screens fill the phone

The `main` container, and any container you open with `go_to()`, fills the whole screen
unless you give it a `width` or `height`. You don't need `width: max` and `height: max`
on a screen.

Your app never draws under the notch, the status bar or the home indicator: Vi keeps it
inside the phone's *safe area*, and moves it up when the keyboard opens.

## Try it

Press **Try it** to run an example in the phone, then change it.

### A screen with header, body and footer

```vi
main main_screen:
  children: [header, body, footer]

  header:
    height: 10
    color: blue[600]
    align_children: center
    text_content: "Header"
    text_color: white

  body:
    height: max
    align_children: center
    text_content: "The main container fills the screen."

  footer:
    height: 8
    color: gray[200]
    align_children: center
    text_content: "Footer"
```
