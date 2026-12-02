<script lang="ts">
  /** Image tab with zoom (wheel / buttons / fit), checkerboard background. */
  import { api } from '$lib/tauri';
  import { errMsg } from '$lib/stores/dialogs.svelte';

  let { path }: { path: string } = $props();
  let src = $state<string | null>(null);
  let error = $state<string | null>(null);
  let zoom = $state<number | 'fit'>('fit');
  let natural = $state({ w: 0, h: 0 });

  $effect(() => {
    const p = path;
    src = null;
    error = null;
    api.readDataUrl(p).then((u) => (src = u)).catch((e) => (error = errMsg(e)));
  });

  function wheel(e: WheelEvent) {
    if (!e.ctrlKey) return;
    e.preventDefault();
    const z = zoom === 'fit' ? 1 : zoom;
    zoom = Math.max(0.1, Math.min(16, z * (e.deltaY < 0 ? 1.15 : 1 / 1.15)));
  }
</script>

<div class="viewer" onwheel={wheel}>
  <div class="tools">
    <button class="nb sm" aria-label="Zoom out" onclick={() => (zoom = Math.max(0.1, (zoom === 'fit' ? 1 : zoom) / 1.25))}><i class="ti ti-zoom-out"></i></button>
    <span class="z">{zoom === 'fit' ? 'Fit' : `${Math.round(zoom * 100)}%`}</span>
    <button class="nb sm" aria-label="Zoom in" onclick={() => (zoom = Math.min(16, (zoom === 'fit' ? 1 : zoom) * 1.25))}><i class="ti ti-zoom-in"></i></button>
    <button class="nb sm" aria-label="Fit" title="Fit" onclick={() => (zoom = 'fit')}><i class="ti ti-arrows-minimize"></i></button>
    <button class="nb sm" aria-label="Actual size" title="100%" onclick={() => (zoom = 1)}>1:1</button>
    {#if natural.w}<span class="dim">{natural.w} × {natural.h}</span>{/if}
  </div>
  <div class="stage" class:fit={zoom === 'fit'}>
    {#if error}<div class="empty"><i class="ti ti-photo-off big"></i><p>{error}</p></div>
    {:else if src}
      <img {src} alt={path} style={zoom === 'fit' ? '' : `width:${natural.w * zoom}px`} onload={(e) => { const i = e.currentTarget as HTMLImageElement; natural = { w: i.naturalWidth, h: i.naturalHeight }; }} />
    {:else}<div class="spinner"></div>{/if}
  </div>
</div>

<style>
  .viewer { position: absolute; inset: 0; display: flex; flex-direction: column; background: var(--code-bg); }
  .tools { height: 34px; display: flex; align-items: center; gap: 6px; padding: 0 10px; border-bottom: 1px solid var(--line); font-size: 11.5px; color: var(--text-2); }
  .z { min-width: 44px; text-align: center; font-family: var(--mono); }
  .dim { margin-left: auto; font-family: var(--mono); color: var(--text-3); }
  .stage { flex: 1; overflow: auto; display: flex; align-items: center; justify-content: center; padding: 20px;
    background-image: linear-gradient(45deg, #0c0c24 25%, transparent 25%), linear-gradient(-45deg, #0c0c24 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #0c0c24 75%), linear-gradient(-45deg, transparent 75%, #0c0c24 75%);
    background-size: 20px 20px; background-position: 0 0, 0 10px, 10px -10px, -10px 0; }
  .stage.fit img { max-width: 100%; max-height: 100%; object-fit: contain; }
  img { image-rendering: auto; box-shadow: 0 8px 30px rgba(0,0,0,0.6); }
</style>
