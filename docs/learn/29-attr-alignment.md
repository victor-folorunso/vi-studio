# Alignment, padding and margin

**Terminology:**
- **self** attributes - apply to the container itself
- **children** attributes - apply to child containers within the container

**align_self**
- Keywords: `center`, `centre`, `top`, `bottom`, `left`, `right`
- Alignment of the container within its parent.

```vi
align_self: centre
align_self: center       <# same as centre #>
align_self: bottom, right  <# positioned at bottom-right corner #>
```

**align_children**
- Keywords: `center`, `centre`, `left`, `right`, `top`, `bottom`
- Alignment of child containers within this container.

```vi
align_children: center
align_children: left
```

**self_padding_top, self_padding_bottom, self_padding_left, self_padding_right**
- Type: number
- Padding for specific sides of the container itself.

```vi
self_padding_top: 5
self_padding_bottom: 10
self_padding_left: 8
self_padding_right: 8
```

**children_padding**
- Type: number
- Spacing between child containers.

```vi
children_padding: 10
```

**children_padding_top, children_padding_bottom, children_padding_left, children_padding_right**
- Type: number
- Padding for specific sides of the children area.

```vi
children_padding_top: 5
children_padding_bottom: 10
```

**children_padding_color**
- Type: color name | `rgb()` | color with shade
- Color of the padding area for children.

```vi
children_padding_color: white
children_padding_color: rgb(240, 240, 240)
```

## Spacing

**margin**
- Type: number | array
- Outer spacing around the container.

```vi
margin: 10              <# all sides #>
margin: [5, 10]         <# vertical, horizontal #>
margin: [5, 10, 5, 10]  <# top, right, bottom, left #>
```

## Try it

Press **Try it** to run an example in the phone, then change it.

### Alignment and padding

```vi
main main_screen:
  children_padding: 8
  children: [centred, corner]

  centred:
    height: 30
    color: gray[200]
    align_children: center
    text_content: "align_children: center"

  corner:
    height: 30
    color: gray[300]
    children: [dot]

    dot:
      width: 15
      height: 15
      shape: circle
      color: red[400]
      align_self: bottom, right
```
