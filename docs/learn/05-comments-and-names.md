# Comments and names

A `#` starts a comment that runs to the end of the line. `<# … #>` holds a comment over several
lines. Vi ignores comments; they are notes for people.

```vi
<# A greeting card.
   This comment spans three lines. #>
main greeting_card:
  color: blue[50]          # a light blue background
  arrange: center
  children:
    greeting_text:
      text: "Hello from Vi!"
      text_style: 22
```

Names are lowercase words joined with underscores: `greeting_card`, `add_task`, `high_score`.
A name says what the thing is or does. Vi tells the kinds of names apart by how they are written:

| Written like | It is | Example |
|---|---|---|
| `name = value` | a variable (data) | `score = 0` |
| `name(…):` + statements | a function (work) | `add_point():` |
| `name:` + attributes | a container (something on screen) | `header:` |
