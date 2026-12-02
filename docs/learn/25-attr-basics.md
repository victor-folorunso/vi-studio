# Attribute syntax

Attributes define how containers look and behave. No units - values are relative to the parent container by default.

## Attribute Syntax

```vi
<# Single attribute #>
attribute: value

<# "to" syntax - 2-element array #>
position: 10 to 90   <# creates [10, 90] - specifically for ranges #>

<# Comma syntax - any number of elements #>
margin: 5, 10, 15, 20
```

## Try it

Press **Try it** to run an example in the phone, then change it.

### Attributes on a container

```vi
main main_screen:
  align_children: center
  children: [badge]

  badge:
    width: 60
    height: 20
    shape: sqircle
    color: orange[300]
    align_children: center
    text_content: "attribute: value"
    text_font_size: 18
```
