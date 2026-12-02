# Welcome to Vi

Vi is a small language for building app screens. You describe what you want —
boxes, text, buttons and the data behind them — and Vi turns it into a real
**React Native** app that runs on Android, iOS and the web.

## How Vi Studio works

- **New Project** (or **Create blank project** in an empty folder) gives you a small app
  to start from: `main.vi` for the app, `config.vi` for its name and icon.
- Write Vi in the editor on the left. The phone on the right updates as you type.
- Turn on **Inspect** (the target icon above the phone) and click anything on the phone to
  jump to its code.
- Press the **QR** button and scan it with **Expo Go** to run the app on your own phone.
- Problems show up as red underlines and in the **Problems** tab.

## The whole idea in one example

```vi
count = 0

increment():
  count = count + 1

main app:
  width: max
  height: max
  children: [display, btn]

display:
  text_content: "Count: {count}"
  text_font_size: 32

btn:
  type: button
  text_content: "+"
  on_click: increment()
```

Three ideas carry the whole language:

1. **Containers** (`display:`, `btn:`) are the things on screen, styled with `attribute: value` lines.
2. **Variables** (`count = 0`) hold your data. When they change, the screen redraws by itself.
3. **Functions** (`increment():`) do the work, usually in response to an event like `on_click`.

Small examples like this one fit in one file. Real apps are split into a few files (settings,
data, screens and their pieces); the templates and the lesson **Imports** show how.

Continue with **Your first app**.
