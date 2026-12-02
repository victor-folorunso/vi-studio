# Scope

## Local Scope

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

## Global Scope

Top-level containers and functions are globally accessible:

```vi
global_container:
  color: blue

main_screen:
  children: [global_container]
```

## Nesting containers

A container used by only one parent belongs inside that parent. Nested containers are
private to their parent, keep the top level short, and fold away with the parent.

```vi
main main_screen:
  children: [header, body]

  header:
    height: 10
    children: [title]

    title:
      text_content: "My app"

  body:
    height: max
```

Keep a container at the top level when several parents use it, or when a function changes
it by name. **Format Document** nests single-use containers for you (turn this off in
Settings → *Nest single-use containers*), and the light bulb offers it too.

## Try it

Press **Try it** to run an example in the phone, then change it.

### A private child, reached through its parent

```vi
reveal():
  message:
    text_content: card.secret.text_content

main main_screen:
  children: [card, show_button, message]

card:
  height: 20
  color: purple[100]
  children: [secret]

  secret:
    text_content: "Nested containers belong to their parent"
    visibility: false

show_button:
  type: button
  width: 50
  text_content: "Reveal"
  on_click: reveal()

message:
  height: 10
  align_children: center
```
