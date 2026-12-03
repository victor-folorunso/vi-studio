# Text

`text:` shows text. `{name}` puts a value inside it; `{{` writes a real brace.
`text_style:` holds the size, the weight, the colour and the font, in any order:

```vi
first_name = "Ada"

main home:
  arrange: center
  space_between: 8
  children:
    hello:
      text: "Hello, {first_name}!"
      text_style: 32, bold, purple[700]
    quiet:
      text: "Weights: thin, light, bold, heavy; also italic and underline."
      text_style: 14, italic, gray[600]
    serif:
      text: "A font by name, in quotes"
      text_style: 18, "Georgia"
```

- A number is the size, in points.
- `bold`, `italic`, `light`, `thin`, `heavy`, `underline`, `strikethrough` are the weights and lines.
- A colour name is the colour. A quoted name is the font.
- Children take on their parent's `text_style`, so set it once on a card.
- Text lines up with `arrange` (there is no separate text alignment).
