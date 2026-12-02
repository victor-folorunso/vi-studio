# Text

**text_content**
- Type: string: supports variable interpolation and multi-line.

```vi
text_content: "Hello World"
text_content: "Hello {user.name}"    <# variable interpolation #>
text_content: "Hello {{user.name}}"  <# literal: Hello {user.name} #>
text_content: "This text can span
               multiple lines in the editor"
```

## Text Styling: Two Syntaxes

**Method 1: Separate Attributes**
```vi
text_font: bold
text_font_size: 18
text_color: blue
```

**Method 2: Array Syntax**
```vi
text_content_style: [font: bold, font_size: 16]
text_content_style: [font: italic, color: blue]
text_content_style: [font: bold, font_size: 20, color: rgb(100, 100, 100)]
```

Both methods work and can be used interchangeably.

**text_content_font** (legacy - prefer `text_font`)
- Type: string - font name or size.

```vi
text_content_font: "16"
text_content_font: "Arial"
```

All font sizes, widths, and layouts are automatically responsive.

## Try it

Press **Try it** to run an example in the phone, then change it.

### Text and text styles

```vi
name = "Vi"

main main_screen:
  children: [big, styled, mixed]

  big:
    height: 15
    text_content: "Hello {name}"
    text_font: bold
    text_font_size: 28

  styled:
    height: 10
    text_content: "Blue italic"
    text_content_style: [font: italic, color: blue]

  mixed:
    height: 10
    text_content: "Gray and small"
    text_color: gray[600]
    text_font_size: 12
```
