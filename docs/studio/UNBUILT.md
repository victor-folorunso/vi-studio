# Changes since the last installer build

The last build was `Vi Studio_0.3.1_x64-setup.exe` (5.5 MiB, 3 Dec 2026; also an .msi), released as v0.3.1. It includes everything up to that day, the contributor files and the GitHub link on the welcome page among them: the website's phone layout, Trip Buddy, Go to Definition across files, containers inside containers seeing the outer values, 160 icons with `_filled` versions, Inspect's coloured spaces, the polished examples and the examples gallery on the welcome page.

Not built yet:

- A loading screen (the Vi mark and a moving bar) shows while Studio starts, instead of a black window.
- Monaco's harmless "Canceled" errors no longer reach the console when an editor closes.
- The loading screen's words and links (there for search engines on the website) are hidden in the desktop app.
- New projects on the desktop only take a template's src/ and assets/. Installing over an older version left its old top-level main.vi and config.vi (with `\assets\icon.png` paths) in the installed templates, and they were copied into every new project.
- The guide and the Arrange lesson show pictures of `arrange:` (spots and spreads).

Rebuild only when the owner says so. Then clear this list.
