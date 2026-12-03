# Changes since the last installer build

The last build was `Vi Studio_0.2.0_x64-setup.exe` (5.05 MiB, 3 Dec 2026; also an .msi), released as v0.2.0. It includes everything up to that day: the redesigned language with the old one removed, breaking changes 1–6 (`empty`, reserved names, time units, `stop(…)`, no built-in media players) and pieces 17–32 (the phone, saved data, the web and the cloud, games, popups, pages, dates, text helpers, forms, sharing and website links, maps, purchases and ads, themes, accessibility warnings, languages, JavaScript files and packages). See `docs/REDESIGN.md` for the details.

Not built yet:

- The website version (docs/studio/WEB.md). The desktop app shares its code, so the next installer also gets: a phone layout when the window is narrower than 760 px (Files / Code / App / Output tabs), and no change otherwise.
- The Trip Buddy template (New Project), and the fixes found while building it: `list = []` in a function type-checks; a dropdown (`place: below x`) stays on the screen; an input nobody has typed in has empty text; `focus()` waits for a field in a popup that is just appearing; tap-size warnings judge the settled size.
- Scrolling containers (`arrange: scroll`) show no scroll bars, so the preview looks like a phone instead of drawing Windows' desktop scroll bars.

Rebuild only when the owner says so. Then clear this list.
