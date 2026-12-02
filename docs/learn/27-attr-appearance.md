# Colours and images

**color**
- Type: color name | `rgb()` | color with shade
- Background color of the container.

```vi
color: red
color: rgb(255, 0, 0)
color: blue[600]   <# shades 50 (lightest) to 900 (darkest); blue alone is blue[500], the iOS system blue #>
color: gray[100]
color: rgb(255, 255, 255, 0.5)   <# a 4th value from 0 to 1 makes it see-through #>
```

**background_image**
- Type: path (relative to project root)
- Background image for the container.

```vi
background_image: \\assets\\hero_image.png
background_image: \\assets\\textures\\wood.jpg
```

**background_image_blur**
- Type: number (0 to 1)
- Blur intensity for background image. 0 is no blur, 1 is fully blurred.

```vi
background_image_blur: 0.5
background_image_blur: 1
```

## Try it

Press **Try it** to run an example in the phone, then change it.

### Colours, shades and rgb()

```vi
main main_screen:
  children: [light, medium, dark, custom]

  light:
    height: 15
    color: blue[100]
    text_content: "blue[100]"

  medium:
    height: 15
    color: blue[400]
    text_content: "blue[400]"

  dark:
    height: 15
    color: blue[800]
    text_content: "blue[800]"
    text_color: white

  custom:
    height: 15
    color: rgb(255, 128, 0)
    text_content: "rgb(255, 128, 0)"
```
