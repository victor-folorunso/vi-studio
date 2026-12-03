/**
 * docs/language/reference.md, written from the vocabulary that drives autocomplete and hover, so
 * the reference and the editor can't disagree. `compiler/tests/reference.test.ts` checks the file
 * is up to date (run it with VI_WRITE_DOCS=1 to rewrite it).
 */
import {
  ARRAY_METHODS, ARRAY_PROPS, ATTRIBUTES, BUILTINS, COLOR_NAMES, COLOR_SHADES, CONFIG_KEYS, DEVICE_WORDS,
  ICONS, KEYWORDS, SHAPES, SPLASH_KEYS, type AttributeEntry,
} from '../vocab';
import { attributeGroup } from './order';

const GROUP_TITLES = ['What it is', 'Size', 'Look', 'Text', 'Layout and space', 'Children', 'Events'];
/** Old forms still accepted, shown only in the "Old names" table. */

const cell = (s: string) => s.replace(/\|/g, '\\|').replace(/\n/g, ' ');
const code = (s: string) => '`' + s.replace(/`/g, "'") + '`';

function table(rows: string[][], head: string[]): string {
  return [`| ${head.join(' | ')} |`, `|${head.map(() => '---').join('|')}|`, ...rows.map((r) => `| ${r.map(cell).join(' | ')} |`)].join('\n');
}

function attrRows(list: AttributeEntry[]): string[][] {
  return list.map((a) => [code(a.name), code(a.detail), a.doc + (a.unsupported ? ' *(not supported yet)*' : '')]);
}

export function referenceMarkdown(): string {
  const out: string[] = [];
  out.push('# Vi reference');
  out.push('');
  out.push('Every attribute, event, built-in function and keyword, written from the same list that drives');
  out.push("autocomplete and hover in Vi Studio (`compiler/src/vocab.ts`). Don't edit this file by hand:");
  out.push('change the vocabulary and run `VI_WRITE_DOCS=1 npx vitest run tests/reference.test.ts` in `compiler/`.');
  out.push('');

  const current = ATTRIBUTES.filter((a) => a.value !== 'event');
  out.push('## Attributes');
  out.push('');
  out.push('In the order **Format Document** puts them: what it is, size, look, text, layout, children, events.');
  for (let g = 0; g < GROUP_TITLES.length - 1; g++) {
    const list = current.filter((a) => attributeGroup(a.name) === g).sort((a, b) => a.name.localeCompare(b.name));
    if (!list.length) continue;
    out.push('');
    out.push(`### ${GROUP_TITLES[g]}`);
    out.push('');
    out.push(table(attrRows(list), ['Attribute', 'Value', 'What it does']));
  }

  out.push('');
  out.push('## Events');
  out.push('');
  const events = ATTRIBUTES.filter((a) => a.value === 'event').sort((a, b) => a.name.localeCompare(b.name));
  out.push(table(attrRows(events), ['Event', 'Value', 'Runs']));

  out.push('');
  out.push('## Built-in functions');
  out.push('');
  out.push(table(BUILTINS.map((b) => [code(b.signature), b.doc]), ['Function', 'What it does']));

  out.push('');
  out.push('## Lists');
  out.push('');
  out.push(table([
    ...ARRAY_METHODS.map((m) => [code(m.signature.replace(/^array\./, 'items.')), m.doc]),
    ...ARRAY_PROPS.map((p) => [code(`items.${p.name}`), p.doc]),
    [code('items[0]'), 'The item at a place, counting from 0.'],
  ], ['Write', 'What it does']));

  out.push('');
  out.push('## Screen sizes');
  out.push('');
  out.push(table(DEVICE_WORDS.map((d) => [code(d.name), d.doc]), ['Word', 'Means']));

  out.push('');
  out.push('## Keywords');
  out.push('');
  out.push(table(KEYWORDS.map((k) => [code(k.name), k.doc]), ['Keyword', 'Means']));

  out.push('');
  out.push('## The config block');
  out.push('');
  out.push(table(attrRows(CONFIG_KEYS), ['Key', 'Value', 'Means']));
  out.push('');
  out.push('Inside `splash:`');
  out.push('');
  out.push(table(attrRows(SPLASH_KEYS), ['Key', 'Value', 'Means']));

  out.push('');
  out.push('## Colours and shapes');
  out.push('');
  out.push(`Colour names: ${COLOR_NAMES.map(code).join(', ')}. Shades: ${COLOR_SHADES.join(', ')} (\`blue[600]\`; 500 is the plain colour).`);
  out.push('Also `rgb(r, g, b)` with an optional opacity from 0 to 1, and hex colours in quotes (`"#FF6B6B"`).');
  out.push('');
  out.push(`Shapes: ${SHAPES.map((s) => code(s.name)).join(', ')}.`);
  out.push('');
  out.push('## Icons');
  out.push('');
  out.push('`icon: name` shows the line icon; add `_filled` for the solid one (`icon: heart_filled`), for example the selected tab of a tab bar.');
  out.push('');
  out.push(ICONS.map(code).join(', ') + '.');

  out.push('');
  return out.join('\n');
}
