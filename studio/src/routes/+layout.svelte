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

  let { children } = $props();
</script>

{@render children()}
