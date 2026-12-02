# Visibility, size and position

**visibility**
- Type: `true` | `false`
- Default: `true`
- Controls whether the container is visible.

```vi
visibility: true   <# visible #>
visibility: false  <# hidden #>
```

## Layout & Sizing

**width**
- Type: number | `max`
- Default: `10`
- Width of the container. Must be specified unless the container is scrollable.

```vi
width: 100
width: max  <# fills parent width #>
```

**height**
- Type: number | `max` | `auto`
- Default: `auto`
- Height of the container. Required for fixed layouts (games, non-scrolling apps).

```vi
height: 50
height: max   <# fills parent height #>
height: auto  <# adjusts to content #>
```

**shape**
- Type: `square` | `circle` | `sqircle` | `cube`
- Default: `square`
- Shape of the container. `cube` is for 3D shapes.

```vi
shape: circle
shape: sqircle  <# rounded square: corners about a fifth of the shorter side, at most 28 #>
shape: cube     <# 3D shape #>
```

**position**
- Type: keyword | coordinates
- Keywords: `left`, `right`, `top`, `bottom`, `middle`
- Coordinates: `[X, Y]` or `[X, Y, Z]` - percentages 0-100, not pixels.

```vi
position: top
position: [50, 50]      <# center: 50% width, 50% height #>
position: [25, 75, 10]  <# 3D position #>
```

## Try it

Press **Try it** to run an example in the phone, then change it.

### Width, height, shape and visibility

```vi
main main_screen:
  align_children: center
  children: [wide, half, circle, hidden]

  wide:
    width: max
    height: 10
    color: blue[200]

  half:
    width: 50
    height: 10
    color: green[300]

  circle:
    width: 30
    height: 30
    shape: circle
    color: purple[300]

  hidden:
    height: 10
    color: red[400]
    visibility: false
```
