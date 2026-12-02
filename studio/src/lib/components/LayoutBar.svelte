<!--
  Layout menu: right-click a container on the phone while Inspect is on.
  Every control writes ordinary Vi attributes on a fixed scale (no pixel nudging):
  where the children sit, where it sits in its parent, row/column, gap, padding and margin.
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
  const PADS = ['self_padding_top', 'self_padding_right', 'self_padding_bottom', 'self_padding_left'];

  function alignValue(r: string, c: string): string {
    if (r === 'center' && c === 'center') return 'center';
    if (r === 'center') return c;
    if (c === 'center') return r;
    return `${r}, ${c}`;
  }
  function alignCell(v: string | undefined): string | null {
    if (!v) return null;
    const parts = v.split(',').map((s) => s.trim());
    const r = parts.find((p) => p === 'top' || p === 'bottom') ?? 'center';
    const c = parts.find((p) => p === 'left' || p === 'right') ?? 'center';
    return `${r}|${c}`;
  }

  const num = (v: string | undefined): number | null => (v !== undefined && /^\d+(\.\d+)?$/.test(v.trim()) ? Number(v) : null);

  /** Padding shown as one number when all four sides match. */
  const padding = $derived.by(() => {
    if (!attrs) return 0;
    const vals = PADS.map((p) => num(attrs[p]) ?? (attrs[p] === undefined ? 0 : NaN));
    return vals.every((v) => v === vals[0]) ? vals[0] : null;
  });
  const gap = $derived(attrs ? (num(attrs.children_padding) ?? (attrs.children_padding === undefined ? 0 : null)) : 0);
  const margin = $derived(attrs ? (num(attrs.margin) ?? (attrs.margin === undefined ? 0 : null)) : 0);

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
  function setAlign(attr: 'align_children' | 'align_self', r: string, c: string) {
    const v = alignValue(r, c);
    set({ [attr]: attrs?.[attr]?.trim() === v ? null : v });
  }
  function setPadding(dir: 1 | -1) {
    const v = out(step(padding, dir));
    set(Object.fromEntries(PADS.map((p) => [p, v])));
  }
  const steppers = $derived([
    { label: 'Gap', val: gap, tip: 'Space between its children (children_padding)', go: (d: 1 | -1) => set({ children_padding: out(step(gap, d)) }) },
    { label: 'Padding', val: padding, tip: 'Space inside it, on all four sides (self_padding_…)', go: setPadding },
    { label: 'Margin', val: margin, tip: 'Space around it (margin)', go: (d: 1 | -1) => set({ margin: out(step(margin, d)) }) },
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
      {#each [['align_children', 'Children sit'], ['align_self', 'Sits in parent']] as [attr, label] (attr)}
        {@const cur = alignCell(attrs[attr])}
        <div class="grp" title={attr === 'align_children' ? 'Where its children sit inside it (align_children). Click again to clear.' : 'Where it sits inside its parent (align_self). Click again to clear.'}>
          <span class="lbl">{label}</span>
          <div class="grid">
            {#each ROWS as r (r)}{#each COLS as c (c)}
              <button class="cell" class:on={cur === `${r}|${c}`} aria-label="{label}: {alignValue(r, c)}" onclick={() => setAlign(attr as 'align_children' | 'align_self', r, c)}></button>
            {/each}{/each}
          </div>
        </div>
      {/each}
      <div class="grp" title="Children in one row or one column (children_direction). Click again for automatic.">
        <span class="lbl">Direction</span>
        <div class="dir">
          <button class="nb sm" class:on={attrs.children_direction === 'row'} aria-label="Row" title="Row" onclick={() => set({ children_direction: attrs?.children_direction === 'row' ? null : 'row' })}><i class="ti ti-arrow-right"></i></button>
          <button class="nb sm" class:on={attrs.children_direction === 'column'} aria-label="Column" title="Column" onclick={() => set({ children_direction: attrs?.children_direction === 'column' ? null : 'column' })}><i class="ti ti-arrow-down"></i></button>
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
