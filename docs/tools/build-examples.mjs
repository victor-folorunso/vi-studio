// Writes the multi-file examples of docs/language/examples.md (Example 2 onwards) from the project
// templates in templates/<id>/, so the docs always show exactly what New Project creates.
// Run from anywhere:  node "docs/tools/build-examples.mjs"   (then node "docs/tools/build-learn.mjs")
// compiler/tests/templates.test.ts checks that examples.md is up to date and that every project compiles.
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const examplesPath = join(root, 'docs', 'language', 'examples.md');

export const EXAMPLES = [
  {
    id: 'counter',
    title: 'Example 2: Counter With a Goal',
    intro: 'The **Counter** template: the counter from *Your first app*, grown into a small app. The count and its functions live in `src/counter.vi`, the colours in `src/theme.vi`, and each piece of the screen in `src/components/`. `src/main.vi` only puts the pieces together; every file sees the names in every other file, so there are no imports. Two spaces with `size: max` share the free room, so the card floats in the middle and the buttons sit near your thumb.',
  },
  {
    id: 'todo',
    title: 'Example 3: To-Do App',
    intro: 'The **To-do** template. `src/tasks.vi` holds the list and everything that changes it; the screen is built from a header, an input bar, one card per task (`repeat: task in tasks`) and an empty state that shows when the list is empty.',
  },
  {
    id: 'tictactoe',
    title: 'Example 4: Tic-tac-toe',
    intro: 'The **Tic-tac-toe** template. `src/game.vi` knows whose turn it is and the score; `src/components/board.vi` draws the 3 × 3 board with `repeat: 3, 3` and checks for a winner by reading the cells with `cell.at(x, y)`.',
  },
  {
    id: 'comet',
    title: 'Example 5: Comet Glide',
    intro: 'The **Comet Glide** template: an arcade game. Tap to push the comet up, gravity pulls it down, and gates of light slide in from the right. `src/play.vi` runs the game loop with `every(0.03, step())` and ends it with `stop(loop)`; everything is placed with `place: x, y`, `on_touch` reacts the moment a finger lands, and `on_hit` notices when the comet touches a pillar. The sky is 1.6 times as tall as it is wide, which is why heights are multiplied by `TALL`.',
  },
];

/** The template's .vi files: src/main.vi and src/config.vi first, then the rest by path. */
export function templateFiles(id) {
  const dir = join(root, 'templates', id);
  const out = [];
  const walk = (d) => {
    for (const f of readdirSync(d)) {
      const p = join(d, f);
      if (statSync(p).isDirectory()) walk(p);
      else if (f.endsWith('.vi')) out.push(relative(dir, p).replace(/\\/g, '/'));
    }
  };
  walk(dir);
  const rank = (p) => (p === 'src/main.vi' ? 0 : p === 'src/config.vi' ? 1 : p.split('/').length > 2 ? 3 : 2);
  out.sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
  return out.map((path) => ({ path, code: readFileSync(join(dir, path), 'utf8').replace(/\r\n/g, '\n') }));
}

export function examplesSection() {
  return EXAMPLES.map((ex) => {
    const files = templateFiles(ex.id);
    const tree = files.map((f) => f.path).join('\n');
    const body = files.map((f) => `### ${f.path}\n\n\`\`\`vi\n${f.code.trimEnd()}\n\`\`\``).join('\n\n');
    return `## ${ex.title}\n\n${ex.intro}\n\n\`\`\`\n${tree}\n\`\`\`\n\n${body}\n`;
  }).join('\n---\n\n');
}

const MARK = '## Example 2';
export function buildExamples(current) {
  const head = current.slice(0, current.indexOf(MARK));
  return head + examplesSection();
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const md = readFileSync(examplesPath, 'utf8').replace(/\r\n/g, '\n');
  writeFileSync(examplesPath, buildExamples(md));
  console.log('wrote docs/language/examples.md from templates/');
}
