# Buttons, inputs and icons

**scrollable**
- Type: `true` | `false`
- Default: `false`
- Makes the container scrollable. Scrollable containers always use `children` (plural), never `child`.

```vi
scrollable: true
```

**type**
- Options: `button` | `link` | `input` | `icon` | `search_bar` | `scroller`
- Defines the container's behavior and adds default attributes.

```vi
type: button
type: input
type: icon
type: search_bar
type: link
```

When a `type` is specified and has required attributes that are not supplied, the compiler will report an error.

**placeholder**
- Type: string
- Placeholder text for input containers. Used with `type: input` or `type: search_bar`.

```vi
type: input
placeholder: "Enter your name..."
```

**icon**
- Type: icon name
- Used with `type: icon`.

```vi
type: icon
icon: "check_circle"
icon: "trash"
icon: "plus"
```

**Supported Icons:**
`plus`, `add`, `trash`, `delete`, `check_circle`, `circle_outline`, `close`, `settings`, `home`, `back`, `forward`, `arrow_back`, `arrow_forward`, `search`, `menu`, `star`, `heart`, `share`, `edit`, `camera`, `image`, `info`, `warning`, `error`, `check`, `refresh`, `send`, `lock`, `person`, `notification`

**id**
- Type: unique identifier: string or number.
- Used for accessing container data across scopes.

```vi
id: unique_identifier
id: 123
id: "user_input_field"
```

## Try it

Press **Try it** to run an example in the phone, then change it.

### Button, input, icon and scrolling

```vi
count = 0

tap():
  count = count + 1

main main_screen:
  scrollable: true
  children: [field, tap_button, star]

  field:
    type: input
    placeholder: "Type here..."
    width: 90

  tap_button:
    type: button
    width: 50
    text_content: "Tapped {count} times"
    on_click: tap()

  star:
    type: icon
    icon: "star"
    icon_size: 48
    color: yellow[700]
```
