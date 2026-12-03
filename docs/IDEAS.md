# Ideas

Ideas worth building one day. Nothing here is decided or scheduled. When one is picked up, its
decisions move to `REDESIGN.md` (language) or `STUDIO_SPEC.md` (Studio) and it leaves this file.

## Parts: ready-made pieces you add to your app

Ready-made headers, footers, tab bars, cards, lists, login, onboarding and settings screens,
empty states. Pick one in Studio, it joins your app, and you write its name in `children:`.
Called **parts** so they aren't confused with templates (whole starter projects).

**Why:** it is the shortest road to "polished interfaces, fast". A student gets a premium look in a
minute, learns by reading how the part is built, and making a good part is an easy first
contribution to the project. Vi already suits it: files see each other without imports, and
containers take values.

**To solve first**

1. **Name clashes.** Every name is shared across the project, so a part's inner `title` would
   collide with the app's. Parts need their own names: a prefix, or a way for a part to keep its
   inner names private. This is the main design question.
2. **Colours.** Parts use agreed theme names (`accent`, `ink`, `card`, `page`) with defaults, so
   they take on the app's theme.
3. **Settings.** A part takes values (title, icon, action) instead of being edited inside.
4. **Updates.** A part is copied into the project and is yours to change; Studio can say when a
   newer version exists.
5. **Quality.** Every part compiles with no warnings, looks good in light and dark, and has a
   preview picture. A gallery of weak parts hurts Vi's image more than no gallery.

**In stages**

1. A free, curated gallery of 20–30 excellent parts in this repository, with an "Add a part" panel
   in Studio that adds the file and writes the part where the cursor is. New parts come by pull
   request.
2. Community parts through a simple public index, with ratings and a "verified" badge.
3. Paid parts only if people ask for them, and then through an existing seller platform first.
   Payments, payouts, taxes and refunds are a business of their own, Vi files are plain text and
   easy to copy, and the core must stay free for students.
