<!--
  The interactive `arrange` demo in the Arrange and place lesson (a ```vi-demo block with "arrange").
  Pick a direction, a spot and a spread: the boxes move, and the panel shows the Vi line and the
  flexbox settings it stands for (what other tools call justify and align).
-->
<script lang="ts">
  const ROWS = ['top', 'center', 'bottom'] as const;
  const COLS = ['left', 'center', 'right'] as const;

  let dir = $state<'column' | 'row'>('column');
  let row = $state<(typeof ROWS)[number]>('top');
  let col = $state<(typeof COLS)[number]>('left');
  let spread = $state<'' | 'spread' | 'even'>('');

  /** The spot words, as Vi writes them: `center`, `top`, `bottom right`… */
  const spot = $derived.by(() => {
    if (row === 'center' && col === 'center') return 'center';
    if (row === 'center') return col;
    if (col === 'center') return row;
    return `${row} ${col}`;
  });
  // top left is where children sit anyway, so it is left out
  const line = $derived(`arrange: ${[dir, spot === 'top left' ? '' : spot, spread].filter(Boolean).join(', ')}`);

  const flex = (w: string) => (w === 'top' || w === 'left' ? 'flex-start' : w === 'center' ? 'center' : 'flex-end');
  /** Along the direction (justify) and across it (align). */
  const along = $derived(spread === 'spread' ? 'space-between' : spread === 'even' ? 'space-evenly' : flex(dir === 'column' ? row : col));
  const across = $derived(flex(dir === 'column' ? col : row));
</script>

<div class="demo">
  <div class="controls">
    <div class="grp">
      <span class="lbl">Direction</span>
      <div class="seg">
        <button class:on={dir === 'column'} onclick={() => (dir = 'column')}><i class="ti ti-arrow-down"></i>column</button>
        <button class:on={dir === 'row'} onclick={() => (dir = 'row')}><i class="ti ti-arrow-right"></i>row</button>
      </div>
    </div>
    <div class="grp">
      <span class="lbl">Spot</span>
      <div class="grid">
        {#each ROWS as r (r)}{#each COLS as c (c)}
          <button class="cell" class:on={row === r && col === c} aria-label="{r} {c}" title="{r === 'center' && c === 'center' ? 'center' : r === 'center' ? c : c === 'center' ? r : `${r} ${c}`}" onclick={() => ((row = r), (col = c))}></button>
        {/each}{/each}
      </div>
    </div>
    <div class="grp">
      <span class="lbl">Spread</span>
      <div class="seg">
        <button class:on={spread === ''} onclick={() => (spread = '')}>none</button>
        <button class:on={spread === 'spread'} onclick={() => (spread = 'spread')}>spread</button>
        <button class:on={spread === 'even'} onclick={() => (spread = 'even')}>even</button>
      </div>
    </div>
  </div>

  <div class="stage" style="flex-direction:{dir};justify-content:{along};align-items:{across}">
    <div class="box a">a</div>
    <div class="box b">b</div>
    <div class="box c">c</div>
  </div>

  <div class="out">
    <code class="vi">{line}</code>
    <div class="css">
      <span>replaces</span>
      <code>flexDirection: {dir}</code>
      <code>justifyContent: {along}</code>
      <code>alignItems: {across}</code>
    </div>
    <p class="note">
      In a <b>{dir}</b>, the spot's {dir === 'column' ? 'top / bottom' : 'left / right'} word runs <i>along</i> the children
      (justify) and its {dir === 'column' ? 'left / right' : 'top / bottom'} word runs <i>across</i> them (align). Vi works that
      out for you{spread ? `; ${spread} sets the space along the direction` : ''}.
    </p>
  </div>
</div>

<style>
  .demo { margin: 12px 0 18px; padding: 12px; border: 1px solid var(--line-2); border-radius: 10px; background: var(--bg-2); display: flex; flex-direction: column; gap: 12px; }
  .controls { display: flex; flex-wrap: wrap; gap: 16px; align-items: flex-start; }
  .grp { display: flex; flex-direction: column; gap: 6px; }
  .lbl { font-size: 11px; color: var(--text-3); text-transform: uppercase; letter-spacing: 0.04em; }
  .seg { display: flex; gap: 4px; }
  .seg button { display: inline-flex; align-items: center; gap: 4px; height: 26px; padding: 0 10px; border: 1px solid var(--line-2); border-radius: 6px; background: var(--bg-1); color: var(--text-2); cursor: pointer; font: inherit; font-size: 12px; }
  .seg button.on { background: #8b6cff; border-color: transparent; color: #fff; }
  .grid { display: grid; grid-template-columns: repeat(3, 18px); gap: 4px; padding: 4px; border: 1px solid var(--line-2); border-radius: 6px; background: var(--bg-1); }
  .cell { width: 18px; height: 18px; padding: 0; border: 0; border-radius: 4px; background: var(--line-2); cursor: pointer; }
  .cell:hover { background: var(--text-3); }
  .cell.on { background: #8b6cff; }
  .stage { display: flex; gap: 8px; height: 190px; padding: 10px; border-radius: 8px; background: var(--bg-1); border: 1px dashed var(--line-2); transition: all 0.2s; }
  .box { width: 44px; height: 44px; border-radius: 8px; display: grid; place-items: center; color: #fff; font-weight: 600; font-family: var(--mono); flex: none; }
  .a { background: #6b8cff; }
  .b { background: #8b6cff; }
  .c { background: #c06cff; }
  .out { display: flex; flex-direction: column; gap: 6px; }
  .vi { font-family: var(--mono); font-size: 14px; color: var(--text); background: var(--bg-1); padding: 6px 10px; border-radius: 6px; align-self: flex-start; }
  .css { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; font-size: 11.5px; color: var(--text-3); }
  .css code { font-family: var(--mono); padding: 1px 6px; border-radius: 4px; background: var(--bg-1); color: var(--text-2); }
  .note { margin: 0; font-size: 12px; color: var(--text-2); line-height: 1.45; }
</style>
