<script lang="ts">
  import '@fontsource/dm-sans/400.css';
  import '@fontsource/dm-sans/500.css';
  import '@fontsource/dm-sans/600.css';
  import '@fontsource/dm-sans/700.css';
  import '@fontsource/dm-mono/400.css';
  import '@fontsource/dm-mono/500.css';
  import '@fontsource/syne/600.css';
  import '@fontsource/syne/700.css';
  import '@tabler/icons-webfont/dist/tabler-icons.min.css';
  import '../css/fonts.css';
  import '../css/tokens.css';
  import '../css/reset.css';
  import '../css/keyframes.css';
  import '../css/studio.css';

  import { onMount } from 'svelte';

  let { children } = $props();

  // The loading screen from app.html: fade it out once Studio has drawn its first frame.
  onMount(() => {
    const boot = document.getElementById('vi-boot');
    if (!boot) return;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      boot.classList.add('gone');
      setTimeout(() => boot.remove(), 400);
    }));
  });
</script>

{@render children()}
