<script lang="ts">
  /** QR code of the exp:// URL for Expo Go, with copyable URL and LAN/Tunnel toggle. */
  import QRCode from 'qrcode';
  import { preview } from '$lib/stores/preview.svelte';
  import { flags } from '$lib/stores/ui.svelte';
  import { clipboardWrite, openExternal } from '$lib/tauri';

  let svg = $state('');
  let copied = $state(false);
  const url = $derived(preview.status.expUrl);

  $effect(() => {
    const u = url;
    if (!u) {
      svg = '';
      return;
    }
    QRCode.toString(u, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#03030e', light: '#ffffff' } })
      .then((s) => (svg = s))
      .catch(() => (svg = ''));
  });

  async function copy() {
    if (!url) return;
    await clipboardWrite(url);
    copied = true;
    setTimeout(() => (copied = false), 1400);
  }
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && (flags.qrOpen = false)} />

<div class="pop" role="dialog" aria-label="Open on your phone">
  <div class="head">
    <b>Open on your phone</b>
    <button class="ib" aria-label="Close" onclick={() => (flags.qrOpen = false)}><i class="ti ti-x"></i></button>
  </div>
  <div class="seg" role="radiogroup" aria-label="Connection">
    <button role="radio" aria-checked={!preview.status.tunnel} class:on={!preview.status.tunnel} onclick={() => preview.status.tunnel && preview.setTunnel(false)}><i class="ti ti-wifi"></i>LAN</button>
    <button role="radio" aria-checked={preview.status.tunnel} class:on={preview.status.tunnel} onclick={() => !preview.status.tunnel && preview.setTunnel(true)}><i class="ti ti-world"></i>Tunnel</button>
  </div>
  <div class="qr">
    {#if svg}
      {@html svg}
    {:else if preview.busy}
      <div class="spinner blue"></div><small>{preview.status.message ?? 'Starting…'}</small>
    {:else}
      <i class="ti ti-qrcode-off big"></i><small>{preview.status.tunnel && preview.running ? 'Waiting for the tunnel URL…' : 'Start the preview to get a QR code.'}</small>
    {/if}
  </div>
  {#if url}
    <div class="url">
      <code>{url}</code>
      <button class="ib" aria-label="Copy URL" title="Copy" onclick={copy}><i class="ti {copied ? 'ti-check' : 'ti-copy'}"></i></button>
    </div>
  {/if}
  <ol class="steps">
    <li>Install <b>Expo Go</b> from the App Store or Google Play.</li>
    <li>{preview.status.tunnel ? 'Scan the code (any network works in tunnel mode).' : 'Connect the phone to the same Wi-Fi as this PC.'}</li>
    <li>Scan with the camera (iPhone) or inside Expo Go (Android).</li>
  </ol>
  <button class="link" onclick={() => openExternal('https://expo.dev/go')}>Get Expo Go <i class="ti ti-external-link"></i></button>
</div>

<style>
  .pop {
    position: absolute; top: 40px; right: 10px; z-index: 40; width: 290px; padding: 12px; border-radius: var(--r-lg);
    background: linear-gradient(160deg, var(--bg-3), var(--bg-2)); border: 1px solid var(--line-2);
    box-shadow: var(--card-raise-blue), 0 24px 60px rgba(0,0,0,0.7); display: flex; flex-direction: column; gap: 10px;
    animation: reveal-scale .18s var(--ease-out-expo); transform-origin: top right;
  }
  .head { display: flex; align-items: center; justify-content: space-between; font-size: 13px; }
  .seg { display: grid; grid-template-columns: 1fr 1fr; gap: 3px; padding: 3px; border-radius: var(--r-md); background: var(--bg-0); }
  .seg button { height: 26px; display: flex; align-items: center; justify-content: center; gap: 6px; border: none; border-radius: 6px; background: none; color: var(--text-2); font-size: 12px; }
  .seg button.on { background: var(--bg-4); color: var(--text); box-shadow: var(--raise); }
  .qr { aspect-ratio: 1; border-radius: var(--r-md); background: #fff; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; padding: 10px; color: #3a4870; text-align: center; }
  .qr :global(svg) { width: 100%; height: 100%; max-width: none; }
  .qr small { font-size: 11.5px; }
  .qr .big { font-size: 40px; color: #b0b8d0; }
  .url { display: flex; align-items: center; gap: 6px; padding: 4px 4px 4px 8px; border-radius: var(--r-md); background: var(--bg-0); border: 1px solid var(--line-2); }
  .url code { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11px; user-select: all; }
  .steps { list-style: decimal; padding-left: 18px; font-size: 11.5px; color: var(--text-2); display: flex; flex-direction: column; gap: 3px; line-height: 1.45; }
  .link { align-self: flex-start; background: none; border: none; color: var(--blue-bright); font-size: 12px; display: flex; gap: 4px; align-items: center; }
</style>
