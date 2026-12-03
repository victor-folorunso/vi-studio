// Splits docs/language/*.md into short lessons in docs/learn/ plus docs/learn/index.json.
// Run from anywhere:  node "docs/tools/build-learn.mjs"
// Edit the LESSONS table to change the course; the source docs stay the single source of truth:
//   tour.md (the five-minute tour), guide.md (one ## per lesson), studio.md (Vi Studio how-tos),
//   examples.md (the templates, written by build-examples.mjs), cheatsheet.md, and reference.md
//   (written from the compiler's vocabulary by compiler/tests/reference.test.ts).
// Every `vi` block in a lesson runs with Try it, except blocks tagged `vi fragment`;
// compiler/tests/learn.test.ts checks them all.
import { readFileSync, writeFileSync, mkdirSync, rmSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const docs = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = (f) => readFileSync(join(docs, 'language', f), 'utf8').replace(/\r\n/g, '\n').split('\n');
const files = {
  tour: src('tour.md'),
  guide: src('guide.md'),
  ex: src('examples.md'),
  studio: src('studio.md'),
  cheat: src('cheatsheet.md'),
  ref: src('reference.md'),
};

// Each part is [file, 'Heading text'], which takes that heading's section up to the next heading of the
// same or higher level (sub-headings included), or [file, firstLine, lastLine] (1-based, inclusive).
// Prefer headings: line numbers break as soon as the source changes.
const g = (slug, title, summary, heading = title) => ({ section: 'The language', slug, title, summary, parts: [['guide', heading]] });
const b = (slug, title, summary, heading = title) => ({ section: 'Building apps', slug, title, summary, parts: [['guide', heading]] });
const LESSONS = [
  // ── Getting started ──
  { section: 'Getting started', slug: 'welcome', title: 'Welcome to Vi', summary: 'What Vi is and how Vi Studio works.', intro: 'welcome' },
  { section: 'Getting started', slug: 'tour', title: 'Vi in five minutes', summary: 'Containers, data, functions and layout in four small apps.', parts: [['tour', 'A screen is made of containers'], ['tour', 'Data makes the screen change'], ['tour', 'Functions do the work'], ['tour', 'Sizes, space and layout']] },
  { section: 'Getting started', slug: 'first-app', title: 'Your first app', summary: 'A complete counter app, line by line.', parts: [['ex', 'Example 1: Counter App']], lead: 'Here is a complete app: a counter with a header and a round + button. Press **Try it**, or copy it into src/main.vi, and watch the phone update. Notice the three parts: data at the top, a function that changes the data, and containers that draw the screen. (Real projects split these parts into files; the lesson **Files and projects** shows how.)' },
  { section: 'Getting started', slug: 'new-project', title: 'Projects and templates', summary: 'New Project, Create blank project, and how a project is laid out.', parts: [['studio', 'Projects and templates']] },
  // ── The language ──
  g('comments-and-names', 'Comments and names', '# comments, <# blocks #> and snake_case names.'),
  g('containers', 'Containers', 'Everything on screen is a container; children one per line.'),
  g('size-and-space', 'Size and space', 'size out of 100, and space_inside / between / around.'),
  g('arrange-and-place', 'Arrange and place', 'Direction, spot and spread; floating with place. With a live demo.'),
  g('text', 'Text', 'text and text_style.'),
  g('colour-shape-images', 'Colour, shape and images', 'Colours and shades, shape, shadow, see_through, outline, @images.'),
  g('kinds', 'Buttons, inputs and other kinds', 'button, input, search, icon, link and scrolling lists.'),
  g('events', 'Events', 'on_tap, on_hold, on_touch, on_swipe, on_change, on_submit, on_hit.'),
  g('data', 'Data: lists and objects', 'Variables, lists, objects and the list helpers.'),
  g('functions', 'Functions', 'Your own functions and the built-in ones.'),
  g('control-flow', 'Conditions and loops', 'if / else, the inline if, and, or, not, for and while.'),
  g('console-programs', 'Programs without a screen', 'main functions and print().'),
  // ── Building apps ──
  b('screens', 'Screens', 'go_to, go_back, transitions, and phone / tablet / desktop.'),
  b('containers-with-values', 'Containers that take values', 'card(task): one container, many values.'),
  b('repeat', 'Repeating things', 'repeat: task in tasks, grids, index, x, y and .at().'),
  b('reaching-containers', 'Reaching other containers', 'Inside names, parent.name and top-level names.'),
  b('changing-the-screen', 'Changing the screen', 'A dot for one change, a block for several; wait and animate.'),
  b('timers', 'Timers and games', 'every(), stop(), on_touch, place: x, y and on_hit.'),
  b('sound-and-video', 'Sound and video', 'play, loop, stop_sounds, audio and video.'),
  b('files', 'Files and projects', 'src/, every file sees every name, one name in one file.'),
  b('config', 'The config block', 'App name, store id, version, icon and splash screen.'),
  b('good-habits', 'Errors and good habits', 'The real error messages and their fixes; how to organise a project.'),
  // ── Vi Studio ──
  { section: 'Vi Studio', slug: 'studio-inspect', title: 'Inspect, move and lay out', summary: 'Find a container’s code, drag it somewhere else, set its layout.', parts: [['studio', 'Inspect: from the phone to the code'], ['studio', 'Move mode'], ['studio', 'The Layout menu'], ['studio', 'Move out and Move in']] },
  { section: 'Vi Studio', slug: 'studio-build', title: 'Build for Android and iOS', summary: 'Store builds and test builds in Expo’s cloud.', parts: [['studio', 'Build for Android and iOS']] },
  { section: 'Vi Studio', slug: 'studio-git', title: 'Source Control (Git)', summary: 'Commits, diffs and publishing to GitHub.', parts: [['studio', 'Source Control (Git)']] },
  { section: 'Vi Studio', slug: 'studio-assistant', title: 'The Assistant', summary: 'A local AI helper that proposes edits you can apply.', parts: [['studio', 'The Assistant']] },
  // ── Examples & reference ──
  { section: 'Examples', slug: 'example-counter', title: 'Example: counter', summary: 'A tally with a goal, split into files.', parts: [['ex', 'Example 2: Counter With a Goal']] },
  { section: 'Examples', slug: 'example-todo', title: 'Example: to-do app', summary: 'Lists, inputs, repeat and an empty state.', parts: [['ex', 'Example 3: To-Do App']] },
  { section: 'Examples', slug: 'example-tictactoe', title: 'Example: tic-tac-toe', summary: 'A two-player game with a 3×3 grid and a scoreboard.', parts: [['ex', 'Example 4: Tic-tac-toe']] },
  { section: 'Examples', slug: 'example-comet', title: 'Example: Comet Glide', summary: 'A tap-to-fly arcade game with every() and place.', parts: [['ex', 'Example 5: Comet Glide']] },
  { section: 'Reference', slug: 'cheat-sheet', title: 'Cheat sheet', summary: 'The whole language on one page.', parts: [['cheat', 1, 9999]] },
  { section: 'Reference', slug: 'reference', title: 'Reference', summary: 'Every attribute, event, built-in and keyword.', parts: [['ref', 1, 9999]] },
];

const WELCOME = `Vi is a small language for building app screens. You describe what you want —
boxes, text, buttons and the data behind them — almost in plain English, and Vi turns it into a
real **React Native** app that runs on Android, iOS and the web.

Vi is for everyone who has an app idea, students most of all. Vi Studio runs on a computer, in a
web browser and on your phone, and each of them builds real apps: you can write one on your phone
and watch it run right there. When you grow past what Vi has, the whole React Native world is
still open to you: a \`.tsx\` file in your project joins the app.

## How Vi Studio works

- **New Project** (or **Create blank project** in an empty folder) gives you a small app
  to start from: \`src/main.vi\` for the app, \`src/config.vi\` for its name and icon.
- Write Vi in the editor on the left. The phone on the right updates as you type.
- Every example in these lessons has a **Try it** button: it runs in the phone, and you can change it.
- Turn on **Inspect** (the target icon above the phone) and click anything on the phone to
  jump to its code.
- Press the **QR** button and scan it with **Expo Go** to run the app on your own phone.
- Problems show up as red underlines and in the **Problems** tab, most with a **Fix** button.

## The whole idea in one example

\`\`\`vi
count = 0

main app:
  arrange: center
  space_between: 16
  children:
    display:
      text: "Count: {count}"
      text_style: 32
    plus:
      button: "+"
      on_tap: count = count + 1
\`\`\`

Three ideas carry the whole language:

1. **Containers** (\`display:\`, \`plus:\`) are the things on screen, described with \`attribute: value\` lines.
2. **Variables** (\`count = 0\`) hold your data. When they change, the screen redraws by itself.
3. **Functions** do the work, usually in response to an event like \`on_tap\`.

Continue with **Vi in five minutes**.`;

// Which lines are headings: `#` lines outside ``` fences (a Vi `# comment` in a code block is not one).
function headingFlags(lines) {
  let fenced = false;
  return lines.map((l) => {
    if (/^\s*```/.test(l)) {
      fenced = !fenced;
      return false;
    }
    return !fenced && /^#{1,6}\s/.test(l);
  });
}

// Turn a slice into a lesson body: drop the source's own top heading and ---
// rules, and shift headings so the lesson's sub-sections start at ##.
function body(lines, keepHeading = false) {
  let out = lines.filter((l) => l.trim() !== '---');
  while (out.length && out[0].trim() === '') out.shift();
  if (!keepHeading && /^#{1,6}\s/.test(out[0] ?? '')) out.shift();
  while (out.length && out[0].trim() === '') out.shift();
  const heads = headingFlags(out);
  const levels = out.filter((_, i) => heads[i]).map((l) => l.match(/^#+/)[0].length);
  const shift = levels.length ? Math.min(...levels) - 2 : 0;
  out = out.map((l, i) => {
    if (!heads[i]) return l;
    const m = l.match(/^(#{1,6})(\s.*)$/);
    return '#'.repeat(Math.max(2, m[1].length - shift)) + m[2];
  });
  while (out.length && out.at(-1).trim() === '') out.pop();
  return out.join('\n').replace(/\n{3,}/g, '\n\n');
}

// The lines of one heading's section: from the heading to the next heading of the same or higher level.
function section(lines, heading) {
  const heads = headingFlags(lines);
  const start = lines.findIndex((l, i) => heads[i] && l.replace(/^#+\s+/, '').trim() === heading);
  if (start < 0) throw new Error(`heading not found: ${heading}`);
  const level = lines[start].match(/^#+/)[0].length;
  let end = start + 1;
  while (end < lines.length && !(heads[end] && lines[end].match(/^#+/)[0].length <= level)) end++;
  return lines.slice(start, end);
}

const outDir = join(docs, 'learn');
mkdirSync(outDir, { recursive: true });
for (const f of readdirSync(outDir)) rmSync(join(outDir, f), { force: true });

const index = LESSONS.map((l, i) => {
  const n = String(i + 1).padStart(2, '0');
  const file = `${n}-${l.slug}.md`;
  const text =
    l.intro === 'welcome'
      ? WELCOME
      : l.parts
          .map(([f, a, b], i) => body(typeof a === 'string' ? section(files[f], a) : files[f].slice(a - 1, b), i > 0))
          .join('\n\n');
  const note = (l.note ? `> **Note:** ${l.note}\n\n` : '') + (l.lead ? `${l.lead}\n\n` : '');
  writeFileSync(join(outDir, file), `# ${l.title}\n\n${note}${text}\n`);
  return { id: l.slug, file, title: l.title, section: l.section, summary: l.summary };
});

writeFileSync(join(outDir, 'index.json'), JSON.stringify({ lessons: index }, null, 2) + '\n');
console.log(`wrote ${index.length} lessons to docs/learn/`);
