# Changes since the last installer build

The last build was `Vi Studio_0.2.0_x64-setup.exe` (5.05 MiB, 3 Dec 2026; also an .msi), released as v0.2.0. It includes everything up to that day: the redesigned language with the old one removed, breaking changes 1–6 (`empty`, reserved names, time units, `stop(…)`, no built-in media players) and pieces 17–32 (the phone, saved data, the web and the cloud, games, popups, pages, dates, text helpers, forms, sharing and website links, maps, purchases and ads, themes, accessibility warnings, languages, JavaScript files and packages). See `docs/REDESIGN.md` for the details.

Not built yet:

- The website version (docs/studio/WEB.md). The desktop app shares its code, so the next installer also gets: a phone layout when the window is narrower than 760 px (Files / Code / App / Output tabs), and no change otherwise.
- The Trip Buddy template (New Project), and the fixes found while building it: `list = []` in a function type-checks; a dropdown (`place: below x`) stays on the screen; an input nobody has typed in has empty text; `focus()` waits for a field in a popup that is just appearing; tap-size warnings judge the settled size.
- Scrolling containers (`arrange: scroll`) show no scroll bars, so the preview looks like a phone instead of drawing Windows' desktop scroll bars.
- Go to Definition on a name from another project file opens that file, even when it isn't open in a tab, instead of jumping to the top of the current file. Theme colours named in `themes:` in another file (like `page` from theme.vi) now have hover, completion and Go to Definition. The breadcrumb and outline list only the current file's names.
- A container written inside another sees the outer one's values (its parameters, the repeat item, `index`, `x`, `y`). Names from config and themes in another file (languages, themes, products) are known to hover and no longer underlined. Unknown icon names are caught before the app runs, with a "did you mean".
- 160 icons, each as a line icon and a solid `_filled` one (Apple-style Ionicons).
- Inspect draws a container's spaces in colour: inside (green), around (orange), between children (purple), with their sizes.
- Every example polished (shadows, rows, real icons in Trip Buddy's tab bar, menus and cards). The welcome page shows the examples with pictures and opens New Project on the one you pick; the phone-friendly tagline; the dialog's hints wrap at words.
- The web preview swaps in the new build only once it has drawn, so it no longer flashes white on each edit, and the splash screen shows only when the app starts.

Rebuild only when the owner says so. Then clear this list.
