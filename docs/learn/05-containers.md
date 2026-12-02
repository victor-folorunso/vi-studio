# Containers

Everything in Vi is a container. Containers are the building blocks of your UI and are styled using attributes (key-value pairs).

## Basic Container Syntax

```vi
container_name:
  attribute1: value1
  attribute2: value2
  attribute3: value3
```

## Nested Containers (Parent-Child Relationships)

```vi
parent_container:
  color: blue
  children: [child1, child2]

child1:
  color: red
  height: 50

child2:
  color: green
  width: 100
```

**Key Concepts:**
- Children inherit certain properties from parents (unless explicitly overridden).
- By default, a child cannot be wider or taller than its parent when the parent has a definite size.
- All inherited styles pass down from one generation to the next until explicitly overridden.

## Multiple Containers with the Same Style

Use commas to apply the same styling to multiple containers:

```vi
container1, container2, container3:
  color: red
  shape: square
  height: 100
  width: 100
```

## Try it

Press **Try it** to run an example in the phone, then change it.

### Containers inside containers

```vi
main main_screen:
  color: gray[100]
  children: [header, body]

  header:
    height: 12
    color: purple[400]
    align_children: center
    children: [title]

    title:
      text_content: "Containers"
      text_color: white
      text_font_size: 20

  body:
    height: max
    align_children: center
    text_content: "Everything on screen is a container."
```
