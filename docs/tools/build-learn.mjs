// Splits docs/language/*.md into short lessons in docs/learn/ plus docs/learn/index.json.
// Run from anywhere:  node "docs/tools/build-learn.mjs"
// Edit the LESSONS table to change the course; the source docs stay the single source of truth.
import { readFileSync, writeFileSync, mkdirSync, rmSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TRY_IT } from './try-it.mjs';

const docs = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = (f) => readFileSync(join(docs, 'language', f), 'utf8').replace(/\r\n/g, '\n').split('\n');
const files = { wiki: src('wiki.md'), attrs: src('attributes.md'), ex: src('examples.md'), more: src('more.md'), studio: src('studio.md') };

// Each part is [file, 'Heading text'], which takes that heading's section up to the next heading of the
// same or higher level (sub-headings included), or [file, firstLine, lastLine] (1-based, inclusive).
// Prefer headings: line numbers break as soon as the source changes.
const LESSONS = [
  // ── Getting started ──
  { section: 'Getting started', slug: 'welcome', title: 'Welcome to Vi', summary: 'What Vi is and how Vi Studio works.', intro: 'welcome' },
  { section: 'Getting started', slug: 'first-app', title: 'Your first app', summary: 'A complete counter app, line by line.', parts: [['ex', 'Example 1: Counter App']], lead: 'Here is a complete app: a counter with a header and a round + button. Copy it into main.vi and watch the phone update. Notice the three parts: data at the top, a function that changes the data, and containers that draw the screen. (Real projects split these parts into files; the lesson **Imports** shows how.)' },
  { section: 'Getting started', slug: 'new-project', title: 'Projects and templates', summary: 'New Project, Create blank project, and how a project is laid out.', parts: [['studio', 'Projects and templates']] },
  // ── Language basics ──
  { section: 'Language basics', slug: 'comments-and-names', title: 'Comments and naming', summary: '<# comments #> and snake_case names.', parts: [['wiki', 'Comments'], ['wiki', 'Naming Conventions']] },
  { section: 'Language basics', slug: 'containers', title: 'Containers', summary: 'Everything on screen is a container.', parts: [['wiki', 'Core Concept: Containers']] },
  { section: 'Language basics', slug: 'types', title: 'Types and inference', summary: 'How Vi tells containers, functions and variables apart.', parts: [['wiki', 'Type System and Inference']] },
  { section: 'Language basics', slug: 'data', title: 'Data: arrays and objects', summary: 'Lists, objects, implicit arrays and key-value pairs.', parts: [['wiki', 'Data Structures']] },
  { section: 'Language basics', slug: 'booleans', title: 'Booleans and comparisons', summary: 'true, false, !, and comparisons.', parts: [['wiki', 'Boolean Operations']] },
  { section: 'Language basics', slug: 'functions', title: 'Functions', summary: 'Your own functions, nested functions and built-ins.', parts: [['wiki', 'Functions']] },
  { section: 'Language basics', slug: 'control-flow', title: 'Conditions and loops', summary: 'if / else, the inline if, for and while.', parts: [['wiki', 'Control Flow']] },
  { section: 'Language basics', slug: 'console-programs', title: 'Programs without a screen', summary: 'main functions and print().', parts: [['more', 'Console programs']] },
  // ── Building apps ──
  { section: 'Building apps', slug: 'main-container', title: 'The main container', summary: 'Where every app starts.', parts: [['wiki', 'The Main Container'], ['more', 'Screens fill the phone']] },
  { section: 'Building apps', slug: 'config', title: 'The config block', summary: 'App name, icon, splash screen, store id; kept in config.vi.', parts: [['wiki', 'The Config Block'], ['more', 'Config in its own file'], ['more', 'Store id and version']] },
  { section: 'Building apps', slug: 'repeat-by', title: 'Repeating containers', summary: 'Grids and lists with repeat_by.', parts: [['wiki', 'The repeat_by Attribute']] },
  { section: 'Building apps', slug: 'accessing-containers', title: 'Reaching other containers', summary: 'id, parent.child and reading values.', parts: [['wiki', 'Accessing Data Across Containers']] },
  { section: 'Building apps', slug: 'scope', title: 'Scope', summary: 'Local and global containers.', parts: [['wiki', 'Scoping Rules'], ['more', 'Nesting containers']] },
  { section: 'Building apps', slug: 'updating-the-display', title: 'Changing the screen', summary: 'Modify containers at run time, and wait_sec.', parts: [['wiki', 'Updating the Display']] },
  { section: 'Building apps', slug: 'timers', title: 'Timers and games', summary: 'every(), stop(), on_touch and placing things with position.', parts: [['more', 'Timers and game loops']] },
  { section: 'Building apps', slug: 'imports', title: 'Imports: one app, many files', summary: 'Splitting an app into config, data, screens and components.', parts: [['more', 'Projects with several files'], ['wiki', 'Importing']], note: 'URL imports are not supported yet; files in your project are.' },
  { section: 'Building apps', slug: 'good-habits', title: 'Errors and good habits', summary: 'How to organise a project, what the compiler checks, best practices.', parts: [['more', 'Organise your project'], ['wiki', 'Error Handling'], ['wiki', 'Best Practices']] },
  // ── Vi Studio ──
  { section: 'Vi Studio', slug: 'studio-inspect', title: 'Inspect, move and lay out', summary: 'Find a container’s code, drag it somewhere else, set its layout.', parts: [['studio', 'Inspect: from the phone to the code'], ['studio', 'Move mode'], ['studio', 'The Layout menu']] },
  { section: 'Vi Studio', slug: 'studio-build', title: 'Build for Android and iOS', summary: 'Store builds and test builds in Expo’s cloud.', parts: [['studio', 'Build for Android and iOS']] },
  { section: 'Vi Studio', slug: 'studio-git', title: 'Source Control (Git)', summary: 'Commits, diffs and publishing to GitHub.', parts: [['studio', 'Source Control (Git)']] },
  { section: 'Vi Studio', slug: 'studio-assistant', title: 'The Assistant', summary: 'A local AI helper that proposes edits you can apply.', parts: [['studio', 'The Assistant']] },
  // ── Attributes ──
  { section: 'Attribute reference', slug: 'attr-basics', title: 'Attribute syntax', summary: 'How attribute values are written.', parts: [['attrs', 2, 6], ['attrs', 'Attribute Syntax']] },
  { section: 'Attribute reference', slug: 'attr-layout', title: 'Visibility, size and position', summary: 'visibility, width, height, shape, position.', parts: [['attrs', 'Display & Visibility'], ['attrs', 'Layout & Sizing']] },
  { section: 'Attribute reference', slug: 'attr-appearance', title: 'Colours and images', summary: 'color, shades, rgb(), background images.', parts: [['attrs', 'Appearance']] },
  { section: 'Attribute reference', slug: 'attr-text', title: 'Text', summary: 'text_content and text styling.', parts: [['attrs', 'Content']] },
  { section: 'Attribute reference', slug: 'attr-alignment', title: 'Alignment, padding and margin', summary: 'align_self, align_children, paddings, margin.', parts: [['attrs', 'Content Alignment & Padding'], ['attrs', 'Spacing']] },
  { section: 'Attribute reference', slug: 'attr-children', title: 'Children', summary: 'children lists and inline containers.', parts: [['attrs', 'Children Management']] },
  { section: 'Attribute reference', slug: 'attr-behavior', title: 'Buttons, inputs and icons', summary: 'type, scrollable, placeholder, icon, id.', parts: [['attrs', 'Behavior']] },
  { section: 'Attribute reference', slug: 'attr-events', title: 'Events', summary: 'on_click, on_touch, long press, swipes and on_collide.', parts: [['attrs', 'Event Listeners']] },
  { section: 'Attribute reference', slug: 'attr-media', title: 'Sound and video', summary: 'play(), audio_content and video_content.', parts: [['attrs', 'Sound and Video']] },
  // ── Examples & reference ──
  { section: 'Examples', slug: 'example-counter', title: 'Example: counter', summary: 'A tally with a goal, split into files.', parts: [['ex', 'Example 2: Counter With a Goal']] },
  { section: 'Examples', slug: 'example-todo', title: 'Example: to-do app', summary: 'Lists, inputs, repeat_by and an empty state.', parts: [['ex', 'Example 3: To-Do App']] },
  { section: 'Examples', slug: 'example-tictactoe', title: 'Example: tic-tac-toe', summary: 'A two-player game with a 3×3 grid and a scoreboard.', parts: [['ex', 'Example 4: Tic-tac-toe']] },
  { section: 'Examples', slug: 'example-comet', title: 'Example: Comet Glide', summary: 'A tap-to-fly arcade game with every() and position.', parts: [['ex', 'Example 5: Comet Glide']] },
  { section: 'Cheat sheet', slug: 'keywords', title: 'Keywords', summary: 'Every keyword and built-in at a glance.', parts: [['wiki', 'Language Keywords Summary']] },
  { section: 'Cheat sheet', slug: 'quick-reference', title: 'Quick reference', summary: 'The syntax on one page.', parts: [['wiki', 'Quick Reference']] },
];

const WELCOME = `Vi is a small language for building app screens. You describe what you want —
boxes, text, buttons and the data behind them — and Vi turns it into a real
**React Native** app that runs on Android, iOS and the web.

## How Vi Studio works

- **New Project** (or **Create blank project** in an empty folder) gives you a small app
  to start from: \`main.vi\` for the app, \`config.vi\` for its name and icon.
- Write Vi in the editor on the left. The phone on the right updates as you type.
- Turn on **Inspect** (the target icon above the phone) and click anything on the phone to
  jump to its code.
- Press the **QR** button and scan it with **Expo Go** to run the app on your own phone.
- Problems show up as red underlines and in the **Problems** tab.

## The whole idea in one example

\`\`\`vi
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
\`\`\`

Three ideas carry the whole language:

1. **Containers** (\`display:\`, \`btn:\`) are the things on screen, styled with \`attribute: value\` lines.
2. **Variables** (\`count = 0\`) hold your data. When they change, the screen redraws by itself.
3. **Functions** (\`increment():\`) do the work, usually in response to an event like \`on_click\`.

Small examples like this one fit in one file. Real apps are split into a few files (settings,
data, screens and their pieces); the templates and the lesson **Imports** show how.

Continue with **Your first app**.`;

// Turn a slice into a lesson body: drop the source's own top heading and ---
// rules, and shift headings so the lesson's sub-sections start at ##.
function body(lines, keepHeading = false) {
  let out = lines.filter((l) => l.trim() !== '---');
  while (out.length && out[0].trim() === '') out.shift();
  if (!keepHeading && /^#{1,6}\s/.test(out[0] ?? '')) out.shift();
  while (out.length && out[0].trim() === '') out.shift();
  const levels = out.filter((l) => /^#{1,6}\s/.test(l)).map((l) => l.match(/^#+/)[0].length);
  const shift = levels.length ? Math.min(...levels) - 2 : 0;
  out = out.map((l) => {
    const m = l.match(/^(#{1,6})(\s.*)$/);
    return m ? '#'.repeat(Math.max(2, m[1].length - shift)) + m[2] : l;
  });
  while (out.length && out.at(-1).trim() === '') out.pop();
  return out.join('\n').replace(/\n{3,}/g, '\n\n');
}

// The lines of one heading's section: from the heading to the next heading of the same or higher level.
function section(lines, heading) {
  const start = lines.findIndex((l) => /^#{1,6}\s/.test(l) && l.replace(/^#+\s+/, '').trim() === heading);
  if (start < 0) throw new Error(`heading not found: ${heading}`);
  const level = lines[start].match(/^#+/)[0].length;
  let end = start + 1;
  while (end < lines.length && !(/^#{1,6}\s/.test(lines[end]) && lines[end].match(/^#+/)[0].length <= level)) end++;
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
  const tries = TRY_IT[l.slug] ?? [];
  const tryText = tries.length
    ? '\n\n## Try it\n\nPress **Try it** to run an example in the phone, then change it.\n\n' +
      tries.map((t) => `### ${t.title}\n\n\`\`\`vi\n${t.code.trimEnd()}\n\`\`\``).join('\n\n')
    : '';
  writeFileSync(join(outDir, file), `# ${l.title}\n\n${note}${text}${tryText}\n`);
  return { id: l.slug, file, title: l.title, section: l.section, summary: l.summary };
});

writeFileSync(join(outDir, 'index.json'), JSON.stringify({ lessons: index }, null, 2) + '\n');
console.log(`wrote ${index.length} lessons to docs/learn/`);
