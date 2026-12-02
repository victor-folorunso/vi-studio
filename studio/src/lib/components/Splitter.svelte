<script lang="ts">
  /** Drag handle between panels. Reports pixel deltas; the owner clamps and stores sizes. */
  let { dir = 'x', onDrag, onEnd, onDblClick }: { dir?: 'x' | 'y'; onDrag: (delta: number) => void; onEnd?: () => void; onDblClick?: () => void } = $props();

  let last = 0;
  let active = $state(false);

  function down(e: PointerEvent) {
    if (e.button !== 0) return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    last = dir === 'x' ? e.clientX : e.clientY;
    active = true;
    document.body.classList.add(dir === 'x' ? 'dragging-x' : 'dragging-y');
  }
  function move(e: PointerEvent) {
    if (!active) return;
    const cur = dir === 'x' ? e.clientX : e.clientY;
    if (cur !== last) onDrag(cur - last);
    last = cur;
  }
  function up() {
    if (!active) return;
    active = false;
    document.body.classList.remove('dragging-x', 'dragging-y');
    onEnd?.();
  }
</script>

<div
  class="splitter {dir}"
  class:active
  role="separator"
  aria-orientation={dir === 'x' ? 'vertical' : 'horizontal'}
  onpointerdown={down}
  onpointermove={move}
  onpointerup={up}
  onpointercancel={up}
  ondblclick={onDblClick}
></div>

<style>
  .splitter { flex-shrink: 0; position: relative; z-index: 5; background: var(--line); transition: background .15s; }
  .splitter.x { width: 1px; cursor: col-resize; }
  .splitter.y { height: 1px; cursor: row-resize; }
  .splitter::before { content: ''; position: absolute; }
  .splitter.x::before { top: 0; bottom: 0; left: -3px; right: -3px; }
  .splitter.y::before { left: 0; right: 0; top: -3px; bottom: -3px; }
  .splitter:hover, .splitter.active { background: var(--ai); box-shadow: 0 0 8px var(--ai-glow); transition-delay: .15s; }
</style>
