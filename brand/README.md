# Vi brand

The Vi mark is a V that holds a stack of containers, each narrower than the one above, the way Vi nests containers.

| File | Use |
| --- | --- |
| `vi-icon.svg` | App icon on its dark tile (`#17112B`). Source for Vi Studio's icons (`npx tauri icon ../brand/vi-icon.svg` from `studio/`). |
| `vi-glyph.svg` | The mark alone in colour, on a transparent background. |
| `vi-glyph-mono.svg` | One colour with the stack cut out. Used for `.vi` file icons (inlined in `studio/src/css/studio.css`) and Android monochrome. |
| `app-assets/*.svg` | Sources for the default Expo assets. |
| `app-assets/*.png` | Rendered 1024px PNGs (favicon 48px). Copied into `preview-template/assets/`, and `icon.png` + `splash-icon.png` (as `splash.png`) go into every new project's `assets/`. |

Colours: violet `#6D4AFF`, tile `#17112B`, stack `#FFFFFF`, `#DCD2FF`, `#B9A8FF`.

To re-render a PNG: `studio/node_modules/.bin/tauri icon app-assets/<name>.svg -o <scratch dir> -p 1024`, then copy `1024x1024.png`.
