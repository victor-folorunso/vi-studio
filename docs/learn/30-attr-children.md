# Children

**children**
- Type: array of container names or function calls.

```vi
children: [header, body, footer]
children: [user_card(user1), user_card(user2)]
```

**Automatic rows**

Children stack from top to bottom, except that children placed next to each other in the list,
each with a set `width`, share a row when their widths add up to 100 or less:

```vi
input_bar:
  width: max
  children: [task_input, add_button]   <# 70 + 25 = 95, so they sit side by side #>

task_input:
  type: input
  width: 70

add_button:
  type: button
  width: 25
```

A child with no `width`, with `width: max`, with `repeat_by`, or with its own `align_self`
always takes a whole line.

**children_direction**
- Type: `row` | `column`
- Overrides the automatic layout: put all children in one row, or one column.

```vi
toolbar:
  children_direction: row
  children: [back, title, menu]
```

**Nested Children Definition:**

Children can be defined inline within the `children` array:

```vi
main main_screen:
  height: max
  width: max
  children: [
    header:
      height: 15
      color: blue,
    body:
      height: max
      children: [content],
    footer
  ]

footer:
  height: 10
  color: gray
```

**Scope Rules:**
- Containers defined inline within `children` arrays are locally scoped to that parent.
- They can be accessed by sibling containers at the same indent level within the same parent.
- They cannot be directly accessed by containers outside the parent hierarchy.
- To access a locally scoped container from outside: `parent_name.child_name`.
- Containers defined at the top level are globally accessible.

## Try it

Press **Try it** to run an example in the phone, then change it.

### Rows from widths, and children_direction

```vi
main main_screen:
  children: [two_up, toolbar]

  two_up:
    height: 20
    children: [left_half, right_half]

    left_half:
      width: 50
      height: 20
      color: blue[200]

    right_half:
      width: 50
      height: 20
      color: green[200]

  toolbar:
    height: 10
    color: gray[200]
    children_direction: row
    children: [back, title]

    back:
      type: icon
      icon: "arrow_back"

    title:
      text_content: "children_direction: row"
```
