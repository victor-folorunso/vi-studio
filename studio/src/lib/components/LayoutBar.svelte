<!--
  Layout menu: right-click a container on the phone while Inspect is on.
  Every control writes ordinary Vi attributes on a fixed scale (no pixel nudging):
  arrange (where the children sit, row/column), place (where it sits in its parent), and
  space_between / space_inside / space_around. Older attributes it replaces are removed.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { service } from '@vi/compiler';
  import { editor } from '$lib/stores/editor.svelte';

  let { menu, onclose }: { menu: { name: string; path: string; count: number; repeated: boolean; x: number; y: number }; onclose: () => void } = $props();

  const name = $derived(menu.name);
  let el = $state<HTMLDivElement | null>(null);
  let w = $state(0);
  let h = $state(0);
  const left = $derived(Math.max(8, Math.min(menu.x + 4, window.innerWidth - w - 8)));
  const top = $derived(Math.max(8, Math.min(menu.y + 4, window.innerHeight - h - 8)));
  const parent = $derived.by(() => {
    const segs = menu.path.split('.');
    return segs.length > 1 ? segs[segs.length - 2] : null;
  });

  onMount(() => {
    const down = (e: PointerEvent) => {
      if (el && !el.contains(e.target as Node)) onclose();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onclose();
      }
    };
    window.addEventListener('pointerdown', down, true);
    window.addEventListener('keydown', key, true);
    window.addEventListener('resize', onclose);
    return () => {
      window.removeEventListener('pointerdown', down, true);
      window.removeEventListener('keydown', key, true);
      window.removeEventListener('resize', onclose);
    };
  });

  // Re-read after every compile (the file text changed).
  const attrs = $derived.by(() => {
    void Object.values(editor.diagnostics);
    const f = editor.fileDefining(name);
    return f ? service.containerAttributes(f.text, name) : null;
  });

  const ROWS = ['top', 'center', 'bottom'] as const;
  const COLS = ['left', 'center', 'right'] as const;
  const SPOT = new Set(['top', 'bottom', 'left', 'right', 'center']);
  /** Older attributes this menu replaces with the new ones when it writes. */
  const words = (v: string | undefined): string[] => (v ? v.split(/[\s,]+/).map((s) => s.trim()).filter(Boolean) : []);
  function spotValue(r: string, c: string): string[] {
    if (r === 'center' && c === 'center') return ['center'];
    if (r === 'center') return [c];
    if (c === 'center') return [r];
    return [r, c];
  }
  function spotCell(ws: string[]): string | null {
    const spot = ws.filter((w) => SPOT.has(w));
    if (!spot.length) return null;
    const r = spot.find((p) => p === 'top' || p === 'bottom') ?? 'center';
    const c = spot.find((p) => p === 'left' || p === 'right') ?? 'center';
    return `${r}|${c}`;
  }
  /** `arrange` as words. */
  const arrange = $derived(attrs ? words(attrs.arrange) : []);
  const place = $derived(attrs ? words(attrs.place) : []);
  const num = (v: string | undefined): number | null => (v !== undefined && /^\d+(\.\d+)?$/.test(v.trim()) ? Number(v) : null);
  const spacing = (v: string | undefined): number | null => (v === undefined ? 0 : num(v));
  /** Padding shown as one number when it is the same on all four sides. */
  const padding = $derived(attrs ? spacing(attrs.space_inside) : 0);
  const gap = $derived(attrs ? spacing(attrs.space_between) : 0);
  const margin = $derived(attrs ? spacing(attrs.space_around) : 0);
  function step(current: number | null, dir: 1 | -1): number {
    const S = service.SPACING_STEPS;
    const at = current === null ? 0 : service.snapSpacing(current);
    const i = S.indexOf(at);
    return S[Math.max(0, Math.min(S.length - 1, (i < 0 ? 0 : i) + dir))];
  }
  const out = (n: number): string | null => (n === 0 ? null : String(n));
  function set(values: Record<string, string | null>) {
    void editor.setContainerAttributes(name, values);
  }
  const join = (ws: string[]): string | null => (ws.length ? ws.join(', ') : null);
  function writeArrange(ws: string[]) {
    set({ arrange: join(ws) });
  }
  function setSpot(which: 'arrange' | 'place', r: string, c: string) {
    const cur = which === 'arrange' ? arrange : place;
    const want = spotValue(r, c);
    const same = spotCell(cur) === `${r}|${c}`;
    const rest = cur.filter((w) => !SPOT.has(w));
    if (which === 'arrange') writeArrange([...rest.filter((w) => w === 'row' || w === 'column'), ...(same ? [] : want), ...rest.filter((w) => w !== 'row' && w !== 'column')]);
    // place holds either words or a point (x, y): a click on the grid always means words
    else set({ place: same ? null : want.join(' ') });
  }
  function setDirection(d: 'row' | 'column') {
    const on = arrange.includes(d);
    const rest = arrange.filter((w) => w !== 'row' && w !== 'column' && w !== 'horizontal' && w !== 'vertical');
    writeArrange(on ? rest : [d, ...rest]);
  }
  function setPadding(dir: 1 | -1) {
    set({ space_inside: out(step(padding, dir)) });
  }
  const steppers = $derived([
    { label: 'Gap', val: gap, tip: 'Space between its children (space_between)', go: (d: 1 | -1) => set({ space_between: out(step(gap, d)) }) },
    { label: 'Padding', val: padding, tip: 'Space inside it, on all four sides (space_inside)', go: setPadding },
    { label: 'Margin', val: margin, tip: 'Space around it (space_around)', go: (d: 1 | -1) => set({ space_around: out(step(margin, d)) }) },
  ]);
</script>

<div class="lmenu" bind:this={el} bind:clientWidth={w} bind:clientHeight={h} style="left:{left}px;top:{top}px" role="dialog" aria-label="Layout of {name}">
  <div class="head">
    <i class="ti ti-layout-board"></i>
    <span class="who" title={menu.path}>{name}</span>
    {#if menu.count > 1}<span class="many" title="Shown {menu.count} times; edits change every copy">×{menu.count}</span>{/if}
    <button class="ib" title="Close (Esc)" aria-label="Close" onclick={onclose}><i class="ti ti-x"></i></button>
  </div>
  <div class="acts">
    <button class="act" onclick={() => { void editor.revealContainer(name); onclose(); }}><i class="ti ti-code"></i>Open code</button>
    {#if parent}<button class="act" onclick={() => { void editor.revealUse(parent!, name); onclose(); }}><i class="ti ti-corner-left-up"></i>Where it's used</button>{/if}
  </div>
  {#if !attrs}
    <p class="dim">Its code isn't in this project.</p>
  {:else}
    {#if menu.count > 1 || menu.repeated}<p class="dim">One container shown {menu.count} times: changes apply to every copy.</p>{/if}
    <div class="sec">
      {#each [['arrange', 'Children sit'], ['place', 'Sits in parent']] as [attr, label] (attr)}
        {@const cur = spotCell(attr === 'arrange' ? arrange : place)}
        <div class="grp" title={attr === 'arrange' ? 'Where its children sit inside it (arrange). Click again to clear.' : 'Where it sits inside its parent (place). Click again to clear.'}>
          <span class="lbl">{label}</span>
          <div class="grid">
            {#each ROWS as r (r)}{#each COLS as c (c)}
              <button class="cell" class:on={cur === `${r}|${c}`} aria-label="{label}: {spotValue(r, c).join(' ')}" onclick={() => setSpot(attr as 'arrange' | 'place', r, c)}></button>
            {/each}{/each}
          </div>
        </div>
      {/each}
      <div class="grp" title="Children in one row or one column (arrange: row / column). Click again for automatic.">
        <span class="lbl">Direction</span>
        <div class="dir">
          <button class="nb sm" class:on={arrange.includes('row')} aria-label="Row" title="Row" onclick={() => setDirection('row')}><i class="ti ti-arrow-right"></i></button>
          <button class="nb sm" class:on={arrange.includes('column')} aria-label="Column" title="Column" onclick={() => setDirection('column')}><i class="ti ti-arrow-down"></i></button>
        </div>
      </div>
    </div>
    <div class="steps">
      {#each steppers as s (s.label)}
        <div class="row" title={s.tip}>
          <span class="lbl">{s.label}</span>
          <button class="st" aria-label="Less {s.label}" onclick={() => s.go(-1)}><i class="ti ti-minus"></i></button>
          <span class="val">{s.val === null ? 'mixed' : s.val}</span>
          <button class="st" aria-label="More {s.label}" onclick={() => s.go(1)}><i class="ti ti-plus"></i></button>
        </div>
      {/each}
    </div>
  {/if}
</div>

<style>
  .lmenu {
    position: fixed; z-index: 1000; width: 236px; padding: 8px; border-radius: 10px;
    background: var(--bg-1); border: 1px solid var(--line-2); box-shadow: 0 12px 32px rgba(0, 0, 0, 0.35);
    font-size: 11.5px; color: var(--text-2); display: flex; flex-direction: column; gap: 8px;
  }
  .head { display: flex; align-items: center; gap: 6px; }
  .who { flex: 1; min-width: 0; font-family: var(--mono); font-weight: 600; color: var(--text-1, var(--text)); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .many { font-family: var(--mono); font-size: 10.5px; padding: 0 5px; border-radius: 4px; background: var(--bg-2); }
  .acts { display: flex; gap: 4px; }
  .act { flex: 1; display: inline-flex; align-items: center; justify-content: center; gap: 4px; height: 24px; border: 1px solid var(--line-2); border-radius: 6px; background: var(--bg-2); color: inherit; cursor: pointer; font-size: 11px; white-space: nowrap; }
  .act:hover { color: var(--text-1, var(--text)); }
  .dim { margin: 0; opacity: 0.75; line-height: 1.35; }
  .sec { display: flex; justify-content: space-between; gap: 6px; }
  .grp { display: flex; flex-direction: column; align-items: center; gap: 4px; }
  .lbl { opacity: 0.85; white-space: nowrap; }
  .grid { display: grid; grid-template-columns: repeat(3, 12px); gap: 3px; padding: 3px; border: 1px solid var(--line-2); border-radius: 5px; }
  .cell { width: 12px; height: 12px; padding: 0; border: 0; border-radius: 3px; background: var(--line-2); cursor: pointer; }
  .cell:hover { background: var(--text-2); }
  .cell.on { background: #8b6cff; }
  .dir { display: flex; flex-direction: column; gap: 3px; }
  .steps { display: flex; flex-direction: column; gap: 4px; border-top: 1px solid var(--line); padding-top: 8px; }
  .row { display: flex; align-items: center; gap: 6px; }
  .row .lbl { flex: 1; }
  .st { width: 22px; height: 22px; padding: 0; display: inline-grid; place-items: center; border: 1px solid var(--line-2); border-radius: 5px; background: transparent; color: inherit; cursor: pointer; font-size: 11px; }
  .st:hover { background: var(--bg-2); }
  .val { min-width: 34px; text-align: center; font-family: var(--mono); }
</style>
