# The config block

The `config` block is a special container for app-wide configuration:

```vi
config:
  app_name: "My App"
  icon: \\assets\\icon.png
  
  splash:
    color: blue
    logo: \\assets\\logo.png
    image: \\assets\\splash_bg.png
    duration: 3
    text_content: "Loading..."
  
  screens:
    mobile: 0 to 600
    tablet: 600 to 1200
    desktop: 1200 to max
```

## Config Attributes

- **app_name** - Application name.
- **icon** - Path to app icon (used for launcher icon generation).
- **splash** - Splash screen configuration:
  - `color` - Background color
  - `logo` - Logo image
  - `image` - Full background image
  - `duration` - How long to show splash (seconds)
  - `text_content` - Text to display
- **screens** - Responsive breakpoints. Defines boolean getters usable in code:
  ```vi
  if (mobile):
    layout = compact_layout
  if (desktop):
    layout = wide_layout
  ```

**Accessing Config Values:**
```vi
title:
  text_content: config.app_name
```

**Where it goes:** keep the `config:` block in its own file, `config.vi`, and bring it in from
`main.vi` with `import config.vi`. New projects start this way. A config in an imported file is the
app's config; when main.vi has one too, the two are merged and main.vi's values win.

**Store builds** use two more keys: `id:` (the store id, like `com.yourname.app`; made from the
name when missing, never change it after publishing) and `version:` (like `"1.2.0"`; build
numbers are automatic).

## Config in its own file

Keep the `config:` block in **config.vi** and bring it in from main.vi with `import config.vi`.
Every new project starts this way.

```vi
<# config.vi #>
config:
  app_name: "Tasks"
  version: "1.0.0"
  icon: \\assets\\icon.png
  splash:
    color: white
    logo: \\assets\\splash.png
    duration: 1
```

```vi
<# main.vi #>
import config.vi

main home:
  text_content: config.app_name
```

- A `config:` in an imported file counts for the whole app, and `config.app_name` works in every file.
- If main.vi has a `config:` too, the two are merged and main.vi's values win; Vi warns about each
  key that is set in both places.
- Keep one config. When two imported files both have one, Vi warns and the first file imported wins.

## Store id and version

Two `config:` keys matter when you publish to Google Play or the App Store
(see the lesson **Build for Android and iOS**):

- `id:` the store id, written like a reversed web address: `id: com.yourname.tasks`. It is
  made from the app name when you leave it out, but set it before your first store build:
  **never change it after publishing**, or the stores see a different app.
- `version:` the version people see in the store, like `"1.2.0"`. Raise it for each release.
  Build numbers are counted up for you.

```vi
config:
  app_name: "Tasks"
  id: com.yourname.tasks
  version: "1.2.0"
```

## Try it

Press **Try it** to run an example in the phone, then change it.

### App name and a splash screen

```vi
config:
  app_name: "Config demo"
  splash:
    color: blue[600]
    text_content: "Loading…"
    text_color: white
    duration: 1

main main_screen:
  align_children: center
  text_content: "The splash screen showed first."
```
