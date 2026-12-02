# Repeating containers

Dynamically generate multiple containers without explicitly creating each one.

**Type:** `int, int` (2D grid) or `int, int, int` (3D grid)

```vi
container:
  repeat_by: 4, 4  <# creates 4x4 grid = 16 containers #>

container:
  repeat_by: 3, 3, 2  <# creates 3x3x2 = 18 containers in 3D #>
```

## Magic Variable: repeat_by.index

When using `repeat_by`, the variable `repeat_by.index` holds the current iteration index (0-based):

```vi
task_list:
  repeat_by: 1, length(items)
  item: items[repeat_by.index]
  text_content: item.name
```

## Accessing Generated Children

Generated containers are named `parent_name_XnYm` (or `_XnYmZp` for 3D), where n, m, and p are the indices:

```vi
screen:
  repeat_by: 4, 4

change_color():
  screen.children.X1Y1:
    color: red
  screen.children.X2Y3:
    color: blue
```

## Styling with repeat_by

Style the repeated container directly, then place it inside a parent - the grid is created automatically:

```vi
grid_box:
  repeat_by: 3, 3
  width: 18
  height: 18
  color: rgb(230, 230, 240)
  shape: sqircle
  align_children: center
  text_content: ""
```

## Try it

Press **Try it** to run an example in the phone, then change it.

### A 3 × 3 grid

```vi
main board:
  align_children: center
  children: [cell]

  cell:
    width: 30
    height: 30
    repeat_by: 3, 3
    shape: sqircle
    color: blue[300]
    align_children: center
    text_content: "{x}, {y}"
```
