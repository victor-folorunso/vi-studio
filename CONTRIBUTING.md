# Contributing to Vi

Thank you for wanting to help. Vi exists so that anyone, students most of all, can build a real
mobile app, on a computer, in a browser or on a phone. Every fix, example, lesson and translation
brings that closer. You don't need to be an expert: plenty of useful work is writing, testing and
making the examples prettier.

## Where to start

- **[Good first issues](https://github.com/victor-folorunso/vi-studio/labels/good%20first%20issue)**:
  small, self-contained tasks with the files named in the issue. A good place for your first pull request.
- **[Help wanted](https://github.com/victor-folorunso/vi-studio/labels/help%20wanted)**: bigger
  pieces, once you know your way around.
- **Try it and report what confused you.** Open [the website](https://victor-folorunso.github.io/vi-studio/),
  build something from the examples, and [open an issue](https://github.com/victor-folorunso/vi-studio/issues/new/choose)
  for anything that broke or didn't make sense. A newcomer's confusion is a bug.

Before you start on an issue, leave a comment saying you're taking it, so two people don't do
the same work. If it's yours and you get stuck, say so in the issue: that's normal and welcome.

## How the project fits together

| Folder | What it is |
|---|---|
| `compiler/` | Vi → React Native compiler and the language service (hover, completion, errors), in TypeScript |
| `runtime/` | The small library generated apps use (`./vi/runtime`) |
| `studio/` | Vi Studio: Tauri 2 + SvelteKit + Monaco. The same code is the website (`studio/src/lib/web`, `studio/player`) |
| `templates/` | The example projects New Project copies |
| `docs/` | `ARCHITECTURE.md` (start here), `language/` (the language guide and reference), `learn/` (the in-app lessons) |
| `preview-template/` | The Expo app the live preview runs in |

`docs/ARCHITECTURE.md` is the contract between the compiler, the runtime and Studio. Read it
before changing how Vi code is translated.

## Set up

You need **Node.js 22 or newer** and Git. To build the desktop app you also need Rust and, on
Windows, the MSVC build tools; most contributions don't need them.

```bash
git clone https://github.com/victor-folorunso/vi-studio.git
cd vi-studio
cd compiler && npm install && cd ..
cd runtime && npm install && cd ..
cd preview-template && npm ci && cd ..
cd studio && npm install
```

Then run the website version of Vi Studio, the quickest way to see your changes:

```bash
cd studio
npm run build:player   # once, and again after changing runtime/
npm run dev:web        # open http://localhost:1420/vi-studio/
```

Or the desktop app: `cd studio && npm run tauri dev`.

## Check your change

```bash
cd compiler && npx vitest run     # compiler and language service tests
cd runtime && npx vitest run      # runtime tests
cd studio && npm run check        # Svelte and TypeScript checks
```

- Changed `runtime/src`? Run `node runtime/sync-to-template.mjs` so the preview uses it.
- Changed `docs/language/`? Run `node docs/tools/build-learn.mjs` to rebuild the lessons. The tests
  compile every example in the docs, so a broken example fails the build.
- Changed a template? Run `node docs/tools/build-examples.mjs`.
- Changed something you can see? Look at it in the preview, on a phone-sized window too.

## Pull requests

1. Fork the repository and make a branch: `git checkout -b fix-short-name`.
2. Keep the change to one thing. Small pull requests get reviewed sooner.
3. Add or update a test when you change the compiler or the runtime.
4. Push and open a pull request. Say what you changed, why, and how you checked it; a screenshot
   helps for anything visual. Link the issue with `Fixes #123`.

Every pull request is read. You may be asked for changes; that's part of the normal process, not
a rejection.

## How Vi is written

These are the ideas behind the language. Changes should keep to them.

- **Plain words.** `size: max`, `arrange: row`, `on_tap: start()`. No jargon a beginner would have
  to look up. The same goes for error messages, docs and Studio's interface: say what happened and
  what to do, in short sentences.
- **Vi does nothing by default.** A container has no colour, no shadow and no spacing until you
  write it. Nothing surprising appears on its own.
- **One way to say a thing.** We don't keep old spellings around for compatibility.
- **Errors early.** If the compiler can catch a mistake before the app runs, it should, with a
  "did you mean".
- **The whole React Native world stays open.** A `.tsx` file in a project joins the app.

## Talking to us

Use [issues](https://github.com/victor-folorunso/vi-studio/issues) for bugs, ideas and questions
(label `question`). Please be kind: see the [Code of Conduct](CODE_OF_CONDUCT.md).

By contributing, you agree that your contributions are licensed under the [MIT License](LICENSE).
