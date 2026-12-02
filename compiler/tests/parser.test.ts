import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { tokenize } from '../src/lexer';
import { parse } from '../src/parser';
import { ViError } from '../src/diagnostics';
import type {
  ArrayExpr, AttributeStmt, CallExpr, ContainerDef, Expr, ForStmt, FunctionDef, IfStmt, InlineContainerExpr,
  KvPairExpr, MethodCallExpr, ModifyContainerStmt, Program, TemplateExpr, TernaryExpr,
} from '../src/ast';

const p = (src: string): Program => parse(tokenize(src));
const fixture = (name: string) => readFileSync(fileURLToPath(new URL(`./fixtures/${name}.vi`, import.meta.url)), 'utf8');
const container = (prog: Program, name: string): ContainerDef => {
  const c = prog.containers.find((x) => x.name === name);
  if (!c) throw new Error(`no container ${name}`);
  return c;
};
const fn = (prog: Program, name: string): FunctionDef => {
  const f = prog.functions.find((x) => x.name === name);
  if (!f) throw new Error(`no function ${name}`);
  return f;
};
const attr = (c: ContainerDef, name: string): Expr => {
  const a = c.attributes.find((x) => x.name === name);
  if (!a) throw new Error(`no attribute ${name} on ${c.name}`);
  return a.value;
};

/** Strips locs so shapes can be compared with toEqual. */
function noLoc(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(noLoc);
  if (v && typeof v === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) if (k !== 'loc' && k !== 'nameLoc') out[k] = noLoc(x);
    return out;
  }
  return v;
}
const expr = (src: string): unknown => noLoc(p(`x = ${src}`).variables[0].value);
const v = (name: string) => ({ kind: 'var', name });
const n = (value: number) => ({ kind: 'literal', value, valueType: 'number' });
const s = (value: string) => ({ kind: 'literal', value, valueType: 'string' });

function parseError(src: string): ViError {
  try {
    p(src);
  } catch (e) {
    if (e instanceof ViError) return e;
    throw e;
  }
  throw new Error('expected a ViError');
}

// ════════════════════════════════════════════════════════════════════

describe('examples.md: counter', () => {
  const prog = p(fixture('counter'));

  it('has the expected top level', () => {
    expect(prog.main).toBe('main_screen');
    expect(prog.variables.map((x) => x.name)).toEqual(['current_index']);
    expect(prog.functions.map((x) => x.name)).toEqual(['increment_counter']);
    expect(prog.containers.map((x) => x.name)).toEqual([
      'main_screen', 'header', 'header_text', 'body', 'counter', 'fab', 'icon_container',
    ]);
  });

  it('parses the function body', () => {
    expect(noLoc(fn(prog, 'increment_counter').body)).toEqual([
      { kind: 'assign', target: v('current_index'), value: { kind: 'binary', op: '+', left: v('current_index'), right: n(1) } },
    ]);
  });

  it('parses attributes', () => {
    const main = container(prog, 'main_screen');
    expect(main.attributes.map((a) => a.name)).toEqual(['color', 'height', 'width', 'children']);
    expect(noLoc(attr(main, 'children'))).toEqual({ kind: 'array', elements: [v('header'), v('body')] });
    expect(noLoc(attr(container(prog, 'header'), 'color'))).toEqual({ kind: 'index', object: v('purple'), index: n(300) });
    expect(noLoc(attr(container(prog, 'fab'), 'align_self'))).toEqual({ kind: 'array', elements: [v('bottom'), v('right')] });
    expect(noLoc(attr(container(prog, 'icon_container'), 'on_click'))).toEqual({ kind: 'call', callee: v('increment_counter'), args: [] });
  });

  it('parses the template string with a mapped loc', () => {
    const t = attr(container(prog, 'counter'), 'text_content') as TemplateExpr;
    expect(t.kind).toBe('template');
    expect(t.parts).toHaveLength(1);
    const e = t.parts[0] as Expr;
    expect(e).toMatchObject({ kind: 'var', name: 'current_index' });
    const line = fixture('counter').split('\n').findIndex((l) => l.includes('"{current_index}"')) + 1;
    const col = fixture('counter').split('\n')[line - 1].indexOf('current_index') + 1;
    expect(e.loc).toEqual({ line, col, endLine: line, endCol: col + 'current_index'.length });
  });

  it('gives containers accurate locs', () => {
    const main = container(prog, 'main_screen');
    const lines = fixture('counter').split('\n');
    const line = lines.findIndex((l) => l.startsWith('main main_screen')) + 1;
    expect(main.nameLoc).toEqual({ line, col: 6, endLine: line, endCol: 17 });
    expect(main.loc.line).toBe(line);
    expect(main.loc.col).toBe(1);
    expect(main.loc.endLine).toBe(line + 4); // children: [header, body]
    const children = main.attributes[3];
    expect(children.nameLoc).toEqual({ line: line + 4, col: 3, endLine: line + 4, endCol: 11 });
    expect(children.loc).toEqual({ line: line + 4, col: 3, endLine: line + 4, endCol: 27 });
  });
});

describe('examples.md: to-do', () => {
  const prog = p(fixture('todo'));

  it('has the expected top level', () => {
    expect(prog.main).toBe('main_screen');
    expect(prog.variables.map((x) => x.name)).toEqual(['items']);
    expect(prog.functions.map((x) => x.name)).toEqual([
      'add_task', 'toggle_task', 'delete_task', 'get_color', 'task_items', 'checkbox', 'task_text', 'delete_icon',
    ]);
    expect(prog.containers.map((x) => x.name)).toEqual(['main_screen', 'header', 'title_container', 'task_list', 'input_bar', 'task_input', 'add_button']);
  });

  it('parses the multi-line items array of objects', () => {
    const items = prog.variables[0].value as ArrayExpr;
    expect(items.kind).toBe('array');
    expect(items.elements).toHaveLength(3);
    expect(noLoc(items.elements[1])).toEqual({
      kind: 'object',
      properties: [
        { key: 'id', value: n(2) },
        { key: 'text', value: s('Finish ViLang docs') },
        { key: 'done', value: { kind: 'literal', value: true, valueType: 'boolean' } },
      ],
    });
  });

  it('parses items.add({ … random(number in range(0, 1000)) … })', () => {
    const stmt = fn(prog, 'add_task').body[0];
    expect(stmt.kind).toBe('expr');
    const call = (stmt as { expr: MethodCallExpr }).expr;
    expect(call).toMatchObject({ kind: 'method_call', object: { kind: 'var', name: 'items' }, method: 'add' });
    const obj = call.args[0];
    expect(obj.kind).toBe('object');
    const id = (obj as { properties: Array<{ value: Expr }> }).properties[0].value;
    expect(noLoc(id)).toEqual({
      kind: 'call',
      callee: v('random'),
      args: [{ kind: 'binary', op: 'in', left: v('number'), right: { kind: 'call', callee: v('range'), args: [n(0), n(1000)] } }],
    });
  });

  it('parses toggle_task with ! and member assignment', () => {
    expect(noLoc(fn(prog, 'toggle_task').body)).toEqual([
      {
        kind: 'assign',
        target: { kind: 'member', object: v('task'), field: 'done' },
        value: { kind: 'unary', op: 'not', operand: { kind: 'member', object: v('task'), field: 'done' } },
      },
    ]);
  });

  it('parses if / else with returns', () => {
    const body = fn(prog, 'get_color').body;
    expect(body).toHaveLength(1);
    const ifs = body[0] as IfStmt;
    expect(noLoc(ifs.condition)).toEqual({ kind: 'member', object: v('task'), field: 'done' });
    expect(noLoc(ifs.thenBody)).toEqual([{ kind: 'return', value: { kind: 'index', object: v('green'), index: n(600) } }]);
    expect(noLoc(ifs.elseBody)).toEqual([{ kind: 'return', value: v('gray') }]);
  });

  it('parses the parameterised container task_items', () => {
    const f = fn(prog, 'task_items');
    expect(f.params).toEqual(['items']);
    expect(f.body.map((x) => x.kind)).toEqual([
      'assign', 'assign', 'attribute', 'attribute', 'attribute', 'attribute', 'attribute', 'attribute', 'attribute',
    ]);
    const attrs = f.body.filter((x): x is AttributeStmt => x.kind === 'attribute').map((x) => x.attribute);
    expect(attrs.map((a) => a.name)).toEqual(['height', 'width', 'repeat_by', 'margin', 'color', 'children', 'event_listeners']);
    expect(noLoc(attrs[2].value)).toEqual({
      kind: 'array',
      elements: [n(1), { kind: 'call', callee: v('length'), args: [v('items')] }],
    });
    expect(noLoc(attrs[6].value)).toEqual({
      kind: 'array',
      elements: [{ kind: 'kvpair', key: 'on_swipe_left', value: { kind: 'call', callee: v('delete_task'), args: [v('task')] } }],
    });
    expect(noLoc(f.body[0])).toEqual({ kind: 'assign', target: v('i'), value: { kind: 'member', object: v('repeat_by'), field: 'index' } });
  });

  it('parses the ternary in checkbox', () => {
    const a = (
      fn(prog, 'checkbox').body.find(
        (st) => st.kind === 'attribute' && st.attribute.name === 'icon',
      ) as AttributeStmt
    ).attribute;
    expect(a.name).toBe('icon');
    expect(noLoc(a.value)).toEqual({
      kind: 'ternary',
      condition: { kind: 'member', object: v('task'), field: 'done' },
      thenExpr: s('check_circle'),
      elseExpr: s('circle_outline'),
    });
  });

  it('parses task_input.id(new_task_input).text_content', () => {
    const on = attr(container(prog, 'add_button'), 'on_click') as CallExpr;
    expect(noLoc(on.args[0])).toEqual({
      kind: 'member',
      object: { kind: 'method_call', object: v('task_input'), method: 'id', args: [v('new_task_input')] },
      field: 'text_content',
    });
  });
});

describe('examples.md: tic-tac-toe', () => {
  const src = fixture('tictactoe');
  const prog = p(src);

  it('has the expected top level', () => {
    expect(prog.main).toBe('main_screen');
    expect(prog.variables.map((x) => x.name)).toEqual(['current_player', 'game_over', 'winner']);
    expect(prog.functions.map((x) => x.name)).toEqual(['make_move', 'check_winner', 'reset_game']);
    expect(prog.containers.map((x) => x.name)).toContain('grid');
  });

  it('keeps the last duplicate attribute in grid', () => {
    const grid = container(prog, 'grid');
    expect(grid.attributes.filter((a) => a.name === 'width')).toHaveLength(1);
    expect(noLoc(attr(grid, 'width'))).toEqual(n(18));
    expect(noLoc(attr(grid, 'height'))).toEqual(n(18));
    expect(noLoc(attr(grid, 'repeat_by'))).toEqual({ kind: 'array', elements: [n(3), n(3)] });
    expect(noLoc(attr(grid, 'on_click'))).toEqual({ kind: 'call', callee: v('make_move'), args: [v('grid')] });
    expect(noLoc(attr(container(prog, 'main_screen'), 'color'))).toEqual({ kind: 'call', callee: v('rgb'), args: [n(240), n(240), n(250)] });
  });

  it('records the replaced grid attributes in duplicates', () => {
    const grid = container(prog, 'grid');
    expect(grid.duplicates!.map((a) => a.name)).toEqual(['width', 'height']);
    expect(noLoc(grid.duplicates!.map((a) => a.value))).toEqual([v('max'), v('max')]);
    const line = src.split('\n').findIndex((l) => l === 'grid:') + 2;
    expect(grid.duplicates![0].nameLoc).toEqual({ line, col: 3, endLine: line, endCol: 8 });
    expect(container(prog, 'main_screen')).not.toHaveProperty('duplicates');
  });

  it('parses the modify statement in make_move', () => {
    const f = fn(prog, 'make_move');
    const ifs = f.body[0] as IfStmt;
    expect(noLoc(ifs.condition)).toEqual({
      kind: 'binary',
      op: 'and',
      left: { kind: 'unary', op: 'not', operand: v('game_over') },
      right: { kind: 'binary', op: '==', left: { kind: 'member', object: v('cell'), field: 'text_content' }, right: s('') },
    });
    expect(ifs.thenBody.map((x) => x.kind)).toEqual(['modify_container', 'expr', 'if']);
    const mod = ifs.thenBody[0] as ModifyContainerStmt;
    expect(noLoc(mod.target)).toEqual(v('cell'));
    expect(mod.attributes.map((a) => a.name)).toEqual(['text_content', 'text_font', 'text_font_size', 'text_color']);
    expect(noLoc(mod.attributes[3].value)).toEqual({
      kind: 'ternary',
      condition: { kind: 'binary', op: '==', left: v('current_player'), right: s('X') },
      thenExpr: v('blue'),
      elseExpr: v('red'),
    });
    const inner = ifs.thenBody[2] as IfStmt;
    expect(inner.thenBody[0]).toMatchObject({ kind: 'assign', value: { kind: 'ternary' } });
  });

  it('parses check_winner', () => {
    const body = fn(prog, 'check_winner').body;
    expect(body.map((x) => x.kind)).toEqual([
      ...Array(9).fill('assign'), ...Array(8).fill('if'), 'assign', 'for', 'if',
    ]);
    expect(noLoc(body[0])).toEqual({
      kind: 'assign',
      target: v('A'),
      value: { kind: 'member', object: { kind: 'member', object: v('grid'), field: 'X0Y0' }, field: 'text_content' },
    });
    const loop = body[18] as ForStmt;
    expect(loop.varName).toBe('cell');
    expect(noLoc(loop.iterable)).toEqual({ kind: 'member', object: v('grid'), field: 'children' });
    expect(loop.body[0].kind).toBe('if');
  });

  it('parses reset_game with a modify inside a for loop', () => {
    const loop = fn(prog, 'reset_game').body[0] as ForStmt;
    const mod = loop.body[0] as ModifyContainerStmt;
    expect(mod.kind).toBe('modify_container');
    expect(noLoc(mod.attributes)).toEqual([{ name: 'text_content', value: s('') }]);
  });

  it('parses the multi-line parenthesised status_text', () => {
    const t = attr(container(prog, 'status_text'), 'text_content') as TernaryExpr;
    expect(t.kind).toBe('ternary');
    expect(noLoc(t.condition)).toEqual(v('game_over'));
    const inner = t.thenExpr as TernaryExpr;
    expect(inner.kind).toBe('ternary');
    expect(noLoc(inner.thenExpr)).toEqual(s("It's a Draw!"));
    expect(noLoc(inner.elseExpr)).toEqual({ kind: 'template', parts: ['Winner: ', v('winner'), '!'] });
    expect(noLoc(t.elseExpr)).toEqual({ kind: 'template', parts: ['Current Player: ', v('current_player')] });

    // the placeholder loc points at the real source position
    const lines = src.split('\n');
    const line = lines.findIndex((l) => l.includes('"Current Player: {current_player}"')) + 1;
    const col = lines[line - 1].indexOf('current_player}') + 1;
    const ph = (t.elseExpr as TemplateExpr).parts[1] as Expr;
    expect(ph.loc).toEqual({ line, col, endLine: line, endCol: col + 14 });
  });
});

// ════════════════════════════════════════════════════════════════════

describe('wiki.md snippets', () => {
  it('multiple containers with the same style', () => {
    const prog = p('container1, container2, container3:\n  color: red\n  shape: square\n');
    expect(prog.containers.map((c) => c.name)).toEqual(['container1', 'container2', 'container3']);
    expect(prog.containers[2].attributes.map((a) => a.name)).toEqual(['color', 'shape']);
    expect(prog.containers[1].nameLoc).toEqual({ line: 1, col: 13, endLine: 1, endCol: 23 });
  });

  it('parameterized containers and calls in children', () => {
    const prog = p('user_card(user):\n  color: white\n  text_content: user.name\n  height: 50\n\nmain_screen:\n  children: [user_card(john), user_card(sarah)]\n');
    expect(fn(prog, 'user_card').body.every((x) => x.kind === 'attribute')).toBe(true);
    expect(noLoc(attr(container(prog, 'main_screen'), 'children'))).toEqual({
      kind: 'array',
      elements: [{ kind: 'call', callee: v('user_card'), args: [v('john')] }, { kind: 'call', callee: v('user_card'), args: [v('sarah')] }],
    });
  });

  it('implicit arrays and kvpair arrays', () => {
    expect(expr('1, 2, 3, 4')).toEqual({ kind: 'array', elements: [n(1), n(2), n(3), n(4)] });
    const prog = p('styles = [\n  font: bold,\n  size: 16,\n  color: blue\n]\n');
    expect(noLoc(prog.variables[0].value)).toEqual({
      kind: 'array',
      elements: [
        { kind: 'kvpair', key: 'font', value: v('bold') },
        { kind: 'kvpair', key: 'size', value: n(16) },
        { kind: 'kvpair', key: 'color', value: v('blue') },
      ],
    });
  });

  it('objects over several lines', () => {
    expect(expr('{ \n  name: "Alice", \n  age: 25, \n  active: true \n}')).toMatchObject({ kind: 'object' });
  });

  it('nested functions', () => {
    const prog = p('outer_function():\n  x = 10\n  \n  inner_function(y):\n    return x + y\n  \n  result = inner_function(5)\n  return result\n');
    const body = fn(prog, 'outer_function').body;
    expect(body.map((x) => x.kind)).toEqual(['assign', 'function_def', 'assign', 'return']);
    const inner = body[1] as { fn: FunctionDef };
    expect(inner.fn.name).toBe('inner_function');
    expect(inner.fn.params).toEqual(['y']);
    expect(noLoc(inner.fn.body)).toEqual([{ kind: 'return', value: { kind: 'binary', op: '+', left: v('x'), right: v('y') } }]);
  });

  it('built-in functions', () => {
    const prog = p(
      'f():\n  visit("https://example.com")\n  wait_sec(3)\n  random_number = random(number in range(1, 100))\n  array_size = length(my_list)\n  go_to(settings_screen)\n  go_back()\n',
    );
    expect(fn(prog, 'f').body.map((x) => x.kind)).toEqual(['expr', 'expr', 'assign', 'assign', 'expr', 'expr']);
  });

  it('conditionals with optional parentheses and else if chains', () => {
    const prog = p(
      'f():\n  if condition:\n    action\n  if (user.age > 18):\n    show_content = true\n  if (score > 90):\n    grade = "A"\n  else if (score > 80):\n    grade = "B"\n  else:\n    grade = "C"\n',
    );
    const body = fn(prog, 'f').body as IfStmt[];
    expect(noLoc(body[0].condition)).toEqual(v('condition'));
    expect(noLoc(body[0].thenBody)).toEqual([{ kind: 'expr', expr: v('action') }]);
    const chain = body[2];
    expect(chain.elseBody).toHaveLength(1);
    const elseIf = chain.elseBody[0] as IfStmt;
    expect(elseIf.kind).toBe('if');
    expect(noLoc(elseIf.condition)).toEqual({ kind: 'binary', op: '>', left: v('score'), right: n(80) });
    expect(noLoc(elseIf.elseBody)).toEqual([{ kind: 'assign', target: v('grade'), value: s('C') }]);
  });

  it('ternaries', () => {
    expect(expr('green[600] if (task.done) else gray[200]')).toMatchObject({ kind: 'ternary' });
    expect(expr('"online" if user.active else "offline"')).toMatchObject({ kind: 'ternary', condition: { kind: 'member' } });
  });

  it('loops', () => {
    const prog = p('f():\n  for user in users:\n    display(user.name)\n  for cell in grid.children:\n    cell:\n      color: blue\n  while (count < 10):\n    count = count + 1\n');
    const body = fn(prog, 'f').body;
    expect(body.map((x) => x.kind)).toEqual(['for', 'for', 'while']);
    expect((body[1] as ForStmt).body[0].kind).toBe('modify_container');
  });

  it('the main container', () => {
    expect(p('main container_name:\n  height: max\n  width: max\n  children: [header, body, footer]\n').main).toBe('container_name');
  });

  it('imports', () => {
    const prog = p(
      'from file.vi import container_name\nfrom file.vi import a, b\nfrom file.vi import *\nimport file.vi\nfrom "https://example.com/components.vi" import button_component\nimport "https://example.com/utils.vi"\nfrom lib\\\\functions.vi import *\n',
    );
    expect(noLoc(prog.imports)).toEqual([
      { source: 'file.vi', items: ['container_name'] },
      { source: 'file.vi', items: ['a', 'b'] },
      { source: 'file.vi', items: null },
      { source: 'file.vi', items: null },
      { source: 'https://example.com/components.vi', items: ['button_component'] },
      { source: 'https://example.com/utils.vi', items: null },
      { source: 'lib/functions.vi', items: null },
    ]);
  });

  it('the config block', () => {
    const prog = p(
      'config:\n  app_name: "My App"\n  icon: \\\\assets\\\\icon.png\n  \n  splash:\n    color: blue\n    logo: \\\\assets\\\\logo.png\n    duration: 3\n    text_content: "Loading..."\n  \n  screens:\n    mobile: 0 to 600\n    tablet: 600 to 1200\n    desktop: 1200 to max\n\ntitle:\n  text_content: config.app_name\n',
    );
    const cfg = prog.config!;
    expect(cfg.name).toBe('config');
    expect(cfg.attributes.map((a) => a.name)).toEqual(['app_name', 'icon']);
    expect(noLoc(attr(cfg, 'icon'))).toEqual({ kind: 'path', path: 'assets/icon.png' });
    expect(cfg.children.map((c) => c.name)).toEqual(['splash', 'screens']);
    expect(noLoc(attr(cfg.children[1], 'desktop'))).toEqual({ kind: 'array', elements: [n(1200), v('max')], isRange: true });
    expect(prog.containers.map((c) => c.name)).toEqual(['title']);
    expect(noLoc(attr(container(prog, 'title'), 'text_content'))).toEqual({ kind: 'member', object: v('config'), field: 'app_name' });
  });

  it('repeat_by and screen.children modify targets', () => {
    const prog = p('screen:\n  repeat_by: 4, 4\n\nchange_color():\n  screen.children.X1Y1:\n    color: red\n  screen.children.X2Y3:\n    color: blue\n');
    const body = fn(prog, 'change_color').body as ModifyContainerStmt[];
    expect(body.map((x) => x.kind)).toEqual(['modify_container', 'modify_container']);
    expect(noLoc(body[0].target)).toEqual({
      kind: 'member',
      object: { kind: 'member', object: v('screen'), field: 'children' },
      field: 'X1Y1',
    });
    expect(body[0].target.loc).toEqual({ line: 5, col: 3, endLine: 5, endCol: 23 });
    expect(body[0].loc).toEqual({ line: 5, col: 3, endLine: 6, endCol: 15 });
  });

  it('repeat_by.index inside a container attribute', () => {
    const prog = p('task_list:\n  repeat_by: 1, length(items)\n  item: items[repeat_by.index]\n  text_content: item.name\n');
    expect(noLoc(attr(container(prog, 'task_list'), 'item'))).toEqual({
      kind: 'index',
      object: v('items'),
      index: { kind: 'member', object: v('repeat_by'), field: 'index' },
    });
  });

  it('nested private containers', () => {
    const prog = p(
      'public_parent:\n  children: [private_child]\n  \n  private_child:\n    text_content: "Secret"\n\nother_container:\n  on_click: display(public_parent.private_child.text_content)\n',
    );
    const parent = container(prog, 'public_parent');
    expect(parent.children.map((c) => c.name)).toEqual(['private_child']);
    expect(parent.children[0].nameLoc).toEqual({ line: 4, col: 3, endLine: 4, endCol: 16 });
    expect(prog.containers.map((c) => c.name)).toEqual(['public_parent', 'other_container']);
  });

  it('wait_sec with modifies', () => {
    const prog = p('show_message():\n  message:\n    visibility: true\n  wait_sec(3)\n  message:\n    visibility: false\n');
    expect(fn(prog, 'show_message').body.map((x) => x.kind)).toEqual(['modify_container', 'expr', 'modify_container']);
  });
});

describe('attributes.md snippets', () => {
  it('to ranges and comma arrays', () => {
    const c = container(p('a:\n  position: 10 to 90\n  margin: 5, 10, 15, 20\n  m2: [5, 10]\n'), 'a');
    expect(noLoc(attr(c, 'position'))).toEqual({ kind: 'array', elements: [n(10), n(90)], isRange: true });
    expect(noLoc(attr(c, 'margin'))).toEqual({ kind: 'array', elements: [n(5), n(10), n(15), n(20)] });
  });

  it('background image paths', () => {
    const c = container(p('a:\n  background_image: \\\\assets\\\\hero_image.png\n  background_image_blur: 0.5\n'), 'a');
    expect(noLoc(attr(c, 'background_image'))).toEqual({ kind: 'path', path: 'assets/hero_image.png' });
  });

  it('interpolation, escaped braces and multi-line text', () => {
    const c = container(
      p('a:\n  t1: "Hello {user.name}"\n  t2: "Hello {{user.name}}"\n  t3: "This text can span\n      multiple lines in the editor"\n'),
      'a',
    );
    expect(noLoc(attr(c, 't1'))).toEqual({ kind: 'template', parts: ['Hello ', { kind: 'member', object: v('user'), field: 'name' }] });
    expect(noLoc(attr(c, 't2'))).toEqual(s('Hello {user.name}'));
    expect(noLoc(attr(c, 't3'))).toEqual(s('This text can span multiple lines in the editor'));
  });

  it('text_content_style kvpair arrays', () => {
    const c = container(p('a:\n  text_content_style: [font: bold, font_size: 20, color: rgb(100, 100, 100)]\n'), 'a');
    expect((attr(c, 'text_content_style') as ArrayExpr).elements.map((e) => (e as KvPairExpr).key)).toEqual(['font', 'font_size', 'color']);
  });

  it('nested children definition (inline containers)', () => {
    const prog = p(
      'main main_screen:\n  height: max\n  width: max\n  children: [\n    header:\n      height: 15\n      color: blue,\n    body:\n      height: max\n      children: [content],\n    footer\n  ]\n\nfooter:\n  height: 10\n  color: gray\n',
    );
    const children = attr(container(prog, 'main_screen'), 'children') as ArrayExpr;
    expect(children.elements.map((e) => e.kind)).toEqual(['inline_container', 'inline_container', 'var']);
    const header = (children.elements[0] as InlineContainerExpr).container;
    expect(header.name).toBe('header');
    expect(noLoc(header.attributes)).toEqual([
      { name: 'height', value: n(15) },
      { name: 'color', value: v('blue') },
    ]);
    expect(header.nameLoc).toEqual({ line: 5, col: 5, endLine: 5, endCol: 11 });
    expect(header.loc).toEqual({ line: 5, col: 5, endLine: 7, endCol: 18 });
    const body = (children.elements[1] as InlineContainerExpr).container;
    expect(noLoc(attr(body, 'children'))).toEqual({ kind: 'array', elements: [v('content')] });
    expect(prog.containers.map((c) => c.name)).toEqual(['main_screen', 'footer']);
  });

  it('inline containers nest and support implicit arrays', () => {
    const prog = p('a:\n  children: [\n    box:\n      margin: 1, 2\n      inner:\n        color: red\n  ]\n');
    const box = ((attr(container(prog, 'a'), 'children') as ArrayExpr).elements[0] as InlineContainerExpr).container;
    expect(noLoc(attr(box, 'margin'))).toEqual({ kind: 'array', elements: [n(1), n(2)] });
    expect(box.children.map((c) => c.name)).toEqual(['inner']);
    expect(box.children[0].attributes.map((x) => x.name)).toEqual(['color']);
  });

  it('event_listeners with kvpairs and lists', () => {
    const c = container(
      p('a:\n  event_listeners: [\n    on_click: function_name(),\n    on_long_press: [function1(), function2()],\n    on_swipe_down: action\n  ]\n'),
      'a',
    );
    expect(noLoc(attr(c, 'event_listeners'))).toEqual({
      kind: 'array',
      elements: [
        { kind: 'kvpair', key: 'on_click', value: { kind: 'call', callee: v('function_name'), args: [] } },
        {
          kind: 'kvpair',
          key: 'on_long_press',
          value: { kind: 'array', elements: [{ kind: 'call', callee: v('function1'), args: [] }, { kind: 'call', callee: v('function2'), args: [] }] },
        },
        { kind: 'kvpair', key: 'on_swipe_down', value: v('action') },
      ],
    });
  });

  it('collision events with array keys', () => {
    const c = container(
      p('a:\n  event_listeners: [\n    on_collide: [\n      [object1, object2]: [action1(), action2()],\n      [object3, object4]: [action3()]\n    ]\n  ]\n'),
      'a',
    );
    const coll = ((attr(c, 'event_listeners') as ArrayExpr).elements[0] as KvPairExpr).value as ArrayExpr;
    const first = coll.elements[0] as KvPairExpr;
    expect(first.kind).toBe('kvpair');
    expect(noLoc(first.key)).toEqual({ kind: 'array', elements: [v('object1'), v('object2')] });
  });

  it('id values', () => {
    const c = container(p('a:\n  id: unique_identifier\nb:\n  id: 123\n'), 'a');
    expect(noLoc(attr(c, 'id'))).toEqual(v('unique_identifier'));
  });
});

// ════════════════════════════════════════════════════════════════════

describe('duplicate attributes', () => {
  it('fills duplicates for nested, inline, config and multi-name containers', () => {
    const prog = p(
      `config:
  app_name: "A"
  app_name: "B"
  splash:
    color: red
    color: blue
a:
  color: red
  color: blue
  color: green
  child:
    h: 1
    h: 2
  children: [
    inl:
      w: 1
      w: 2
  ]
b, c:
  x: 1
  x: 2
d:
  x: 1
`,
    );
    expect(noLoc(prog.config!.duplicates)).toEqual([{ name: 'app_name', value: s('A') }]);
    expect(noLoc(prog.config!.children[0].duplicates)).toEqual([{ name: 'color', value: v('red') }]);
    const a = container(prog, 'a');
    expect(noLoc(a.duplicates)).toEqual([
      { name: 'color', value: v('red') },
      { name: 'color', value: v('blue') },
    ]);
    expect(noLoc(attr(a, 'color'))).toEqual(v('green'));
    expect(noLoc(a.children[0].duplicates)).toEqual([{ name: 'h', value: n(1) }]);
    const inl = ((attr(a, 'children') as ArrayExpr).elements[0] as InlineContainerExpr).container;
    expect(noLoc(inl.duplicates)).toEqual([{ name: 'w', value: n(1) }]);
    expect(container(prog, 'b').duplicates).toHaveLength(1);
    expect(container(prog, 'c').duplicates).toHaveLength(1);
    expect(container(prog, 'b').duplicates).not.toBe(container(prog, 'c').duplicates);
    expect(container(prog, 'd')).not.toHaveProperty('duplicates');
  });
});

describe('string tokens without raw', () => {
  it('falls back to the token value', () => {
    const toks = tokenize('x = "Hi {name}"').map(({ raw: _raw, ...t }) => t);
    const tpl = parse(toks).variables[0].value as TemplateExpr;
    expect(noLoc(tpl)).toEqual({ kind: 'template', parts: ['Hi ', v('name')] });
  });
});

describe('expressions', () => {
  it('precedence', () => {
    expect(expr('1 + 2 * 3')).toEqual({ kind: 'binary', op: '+', left: n(1), right: { kind: 'binary', op: '*', left: n(2), right: n(3) } });
    expect(expr('a or b and c')).toEqual({ kind: 'binary', op: 'or', left: v('a'), right: { kind: 'binary', op: 'and', left: v('b'), right: v('c') } });
    expect(expr('not a == b')).toEqual({ kind: 'unary', op: 'not', operand: { kind: 'binary', op: '==', left: v('a'), right: v('b') } });
    expect(expr('-a.b')).toEqual({ kind: 'unary', op: '-', operand: { kind: 'member', object: v('a'), field: 'b' } });
    expect(expr('a - 1')).toEqual({ kind: 'binary', op: '-', left: v('a'), right: n(1) });
  });

  it('nested ternaries are right-associative', () => {
    expect(expr('a if x else b if y else c')).toEqual({
      kind: 'ternary',
      condition: v('x'),
      thenExpr: v('a'),
      elseExpr: { kind: 'ternary', condition: v('y'), thenExpr: v('b'), elseExpr: v('c') },
    });
  });

  it('templates with complex expressions', () => {
    const t = p('x = "Total: {a + b * 2}, {items[0].name}"').variables[0].value as TemplateExpr;
    expect(t.parts.length).toBe(4);
    expect(t.parts[0]).toBe('Total: ');
    expect((t.parts[1] as Expr).kind).toBe('binary');
    expect((t.parts[1] as Expr).loc).toEqual({ line: 1, col: 14, endLine: 1, endCol: 23 });
    expect(t.parts[2]).toBe(', ');
    expect((t.parts[3] as Expr).kind).toBe('member');
  });

  it('template placeholder in a multi-line string maps to the right line', () => {
    const t = p('a:\n  t: "line one\n     and {x}"\n').containers[0].attributes[0].value as TemplateExpr;
    expect(t.parts[0]).toBe('line one and ');
    expect((t.parts[1] as Expr).loc).toEqual({ line: 3, col: 11, endLine: 3, endCol: 12 });
  });

  it('method calls and chained access', () => {
    expect(expr('items.index(t)')).toEqual({ kind: 'method_call', object: v('items'), method: 'index', args: [v('t')] });
    expect(expr('a.b[1].c(2)')).toEqual({
      kind: 'method_call',
      object: { kind: 'index', object: { kind: 'member', object: v('a'), field: 'b' }, index: n(1) },
      method: 'c',
      args: [n(2)],
    });
  });

  it('every expression has a loc', () => {
    const prog = p(fixture('tictactoe'));
    const missing: string[] = [];
    const walk = (x: unknown, path: string): void => {
      if (Array.isArray(x)) return x.forEach((y, i) => walk(y, `${path}[${i}]`));
      if (x && typeof x === 'object') {
        if ('kind' in x && !('loc' in x)) missing.push(path);
        for (const [k, y] of Object.entries(x)) walk(y, `${path}.${k}`);
      }
    };
    walk(prog, 'program');
    expect(missing).toEqual([]);
  });
});

describe('statements', () => {
  it('one-line attribute vs modify block in a function', () => {
    const body = fn(p('f(x):\n  color: red\n  x:\n    color: blue\n'), 'f').body;
    expect(noLoc(body)).toEqual([
      { kind: 'attribute', attribute: { name: 'color', value: v('red') } },
      { kind: 'modify_container', target: v('x'), attributes: [{ name: 'color', value: v('blue') }] },
    ]);
    expect((body[0] as AttributeStmt).attribute.nameLoc).toEqual({ line: 2, col: 3, endLine: 2, endCol: 8 });
  });

  it('modify with grid.X0Y0 target and expression values', () => {
    const body = fn(p('f():\n  grid.X0Y0:\n    text_content: "X" if a else "O"\n    margin: 1, 2\n'), 'f').body;
    const mod = body[0] as ModifyContainerStmt;
    expect(noLoc(mod.target)).toEqual({ kind: 'member', object: v('grid'), field: 'X0Y0' });
    expect(mod.attributes[0].value.kind).toBe('ternary');
    expect(mod.attributes[1].value.kind).toBe('array');
  });

  it('empty function and bare return', () => {
    const prog = p('f():\ng():\n  return\n');
    expect(fn(prog, 'f').body).toEqual([]);
    expect(noLoc(fn(prog, 'g').body)).toEqual([{ kind: 'return', value: null }]);
  });

  it('index assignment and implicit array assignment', () => {
    expect(noLoc(fn(p('f():\n  a[0] = 1, 2\n'), 'f').body)).toEqual([
      { kind: 'assign', target: { kind: 'index', object: v('a'), index: n(0) }, value: { kind: 'array', elements: [n(1), n(2)] } },
    ]);
  });

  it('statement locs span the whole block', () => {
    const ifs = fn(p('f():\n  if a:\n    b = 1\n  else:\n    b = 2\n'), 'f').body[0];
    expect(ifs.loc).toEqual({ line: 2, col: 3, endLine: 5, endCol: 10 });
  });
});

// ════════════════════════════════════════════════════════════════════

describe('errors', () => {
  it('missing colon after a container name', () => {
    const e = parseError('header\n  height: 12\n');
    expect(e.message).toBe("Expected ':' after container name 'header'");
    expect(e.code).toBe('parse/expected-colon');
    expect(e.loc).toEqual({ line: 1, col: 7, endLine: 1, endCol: 8 });

    const m = parseError('main header\n  height: 12\n');
    expect(m.message).toBe("Expected ':' after container name 'header'");
    expect(m.loc).toEqual({ line: 1, col: 12, endLine: 1, endCol: 13 });
  });

  it('missing colon after an attribute name', () => {
    const e = parseError('a:\n  color: red\n  height 12\n');
    expect(e.message).toBe("Expected ':' after attribute name 'height'");
    expect(e.loc).toEqual({ line: 3, col: 10, endLine: 3, endCol: 12 });
  });

  it('missing value', () => {
    const e = parseError('a:\n  color:\n  height: 1\n');
    expect(e.code).toBe('parse/missing-value');
    expect(e.loc).toEqual({ line: 2, col: 3, endLine: 2, endCol: 9 });
  });

  it('extra tokens after a value', () => {
    const e = parseError('a:\n  color: blue red\n');
    expect(e.message).toBe("Unexpected 'red' after the value of 'color'");
    expect(e.loc).toEqual({ line: 2, col: 15, endLine: 2, endCol: 18 });
  });

  it('bad expression', () => {
    const e = parseError('x = 1 +\n');
    expect(e.code).toBe('parse/expected-value');
    expect(e.loc).toEqual({ line: 1, col: 8, endLine: 1, endCol: 9 });
  });

  it('inline if without else', () => {
    const e = parseError('x = a if b\n');
    expect(e.code).toBe('parse/expected-else');
  });

  it('duplicate top-level names', () => {
    const c = parseError('a:\n  color: red\n\na:\n  color: blue\n');
    expect(c.code).toBe('parse/duplicate-container');
    expect(c.message).toBe("Container 'a' is already defined on line 1.");
    expect(c.loc).toEqual({ line: 4, col: 1, endLine: 4, endCol: 2 });
    expect(parseError('f():\n  x\nf():\n  y\n').code).toBe('parse/duplicate-function');
    expect(parseError('x = 1\nx = 2\n').code).toBe('parse/duplicate-variable');
    expect(parseError('main a:\n  c: 1\nmain b:\n  c: 1\n').code).toBe('parse/duplicate-main');
    // same name in different kinds is allowed
    expect(() => p('a = 1\na:\n  color: red\n')).not.toThrow();
  });

  it('bad placeholders', () => {
    const e = parseError('x = "Hi {name"');
    expect(e.code).toBe('parse/unclosed-placeholder');
    expect(e.loc).toEqual({ line: 1, col: 9, endLine: 1, endCol: 10 });
    const b = parseError('x = "Hi {a b}"');
    expect(b.code).toBe('parse/bad-placeholder');
    expect(b.loc).toEqual({ line: 1, col: 12, endLine: 1, endCol: 13 });
    expect(parseError('x = "Hi {}"').code).toBe('parse/empty-placeholder');
  });

  it('block statements need an indented body', () => {
    const e = parseError('f():\n  if a:\n  b = 1\n');
    expect(e.code).toBe('parse/expected-block');
  });

  it('else without if', () => {
    const e = parseError('f():\n  else:\n    x\n');
    expect(e.code).toBe('parse/unexpected-else');
    expect(e.loc).toEqual({ line: 2, col: 3, endLine: 2, endCol: 7 });
  });

  it('member path with a one-line value', () => {
    expect(parseError('f():\n  grid.X0Y0: red\n').code).toBe('parse/expected-block');
  });

  it('missing comma in a list', () => {
    const e = parseError('x = [a b]');
    expect(e.code).toBe('parse/expected-comma');
    expect(e.loc).toEqual({ line: 1, col: 8, endLine: 1, endCol: 9 });
  });

  it('value on the same line as a container name', () => {
    expect(parseError('a: 5\n').message).toContain("to define a variable, write 'a = …'");
  });

  it('top-level junk', () => {
    expect(parseError('  x = 1\n').code).toBe('parse/unexpected-indent');
    expect(parseError('5\n').code).toBe('parse/unexpected-token');
  });
});

describe('performance', () => {
  it('parses a large file quickly', () => {
    const block = (i: number) =>
      `box_${i}:
  color: blue[600] if (a and b) else rgb(1, 2, 3)
  text_content: "Count: {count + ${i}}"
  children: [x, y(z), w]
` +
      `fn_${i}(cell):
  if (cell.text_content == ""):
    cell:
      color: red
  total = total + ${i}
`;
    const src = Array.from({ length: 3000 }, (_, i) => block(i)).join('');
    const t0 = performance.now();
    const prog = p(src);
    expect(prog.containers).toHaveLength(3000);
    expect(prog.functions).toHaveLength(3000);
    expect(performance.now() - t0).toBeLessThan(1500);
  });
});
