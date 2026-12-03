<script lang="ts">
  /** Rendered markdown: Learn lessons (with Copy / Try it on Vi snippets, Prev/Next) and Markdown preview of project files. */
  import { renderMarkdown, snippetKind } from '$lib/learn/markdown';
  import { lessonById, LESSONS } from '$lib/learn/lessons';
  import { editor } from '$lib/stores/editor.svelte';
  import { preview } from '$lib/stores/preview.svelte';
  import { notify } from '$lib/stores/ui.svelte';
  import { clipboardWrite, isWeb } from '$lib/tauri';
  import { layout } from '$lib/stores/layout.svelte';
  import { mount, unmount, tick as settle } from 'svelte';
  import ArrangeDemo from './ArrangeDemo.svelte';

  let { lessonId = null, path = null }: { lessonId?: string | null; path?: string | null } = $props();

  let html = $state('');
  let snippets: Record<string, string> = {};
  let scroller: HTMLDivElement | undefined = $state();
  let tick = $state(0);

  const lesson = $derived(lessonId ? lessonById(lessonId) : null);
  const index = $derived(lesson ? LESSONS.indexOf(lesson) : -1);

  // Re-render the markdown preview when the source model changes.
  $effect(() => {
    if (!path) return;
    const m = editor.model(path);
    if (!m) return;
    const sub = m.onDidChangeContent(() => tick++);
    return () => sub.dispose();
  });

  $effect(() => {
    void tick;
    const md = lesson ? lesson.markdown : path ? (editor.model(path)?.getValue() ?? '') : '';
    let cancelled = false;
    renderMarkdown(md, { viActions: !!lesson }).then((r) => {
      if (cancelled) return;
      html = r.html;
      snippets = r.snippets;
      if (lesson) scroller?.scrollTo({ top: 0 });
    });
    return () => (cancelled = true);
  });

  // Interactive demos (```vi-demo blocks): mounted into their placeholders after each render.
  let article: HTMLElement | undefined = $state();
  $effect(() => {
    void html;
    if (!article) return;
    const mounted: Array<ReturnType<typeof mount>> = [];
    let gone = false;
    settle().then(() => {
      if (gone || !article) return;
      for (const el of article.querySelectorAll<HTMLElement>('.vi-demo[data-demo="arrange"]')) {
        el.replaceChildren();
        mounted.push(mount(ArrangeDemo, { target: el }));
      }
    });
    return () => {
      gone = true;
      for (const m of mounted) unmount(m);
    };
  });

  async function onClick(e: MouseEvent) {
    const btn = (e.target as HTMLElement).closest('button[data-action]') as HTMLButtonElement | null;
    if (btn) {
      const code = snippets[btn.dataset.snippet ?? ''];
      if (!code) return;
      if (btn.dataset.action === 'copy') {
        await clipboardWrite(code);
        btn.innerHTML = '<i class="ti ti-check"></i>Copied';
        setTimeout(() => (btn.innerHTML = '<i class="ti ti-copy"></i>Copy'), 1400);
      } else {
        editor.openPlayground(code);
        if (isWeb) {
          // The browser preview needs nothing installed: start it, and on a phone show the app.
          if (snippetKind(code) === 'app') {
            if (!preview.active) await preview.start();
            if (layout.mobile) layout.mobileView = 'app';
          }
        } else if (!preview.running && snippetKind(code) === 'app') {
          // Console programs run right away; apps need the Expo preview.
          notify.info('Start the preview (F5) to see this snippet on the phone.');
        }
      }
      return;
    }
    const a = (e.target as HTMLElement).closest('a') as HTMLAnchorElement | null;
    if (a) {
      e.preventDefault();
      const href = a.getAttribute('href') ?? '';
      const file = href.replace(/^\.\//, '').split('#')[0];
      const target = LESSONS.find((l) => l.file === file);
      if (target) editor.openLesson(target.id);
      else if (/^https?:/.test(href)) import('$lib/tauri').then((t) => t.openExternal(href));
    }
  }
</script>

<div class="reader-scroll" bind:this={scroller}>
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions, a11y_no_noninteractive_element_interactions -->
  <article class="md" onclick={onClick} bind:this={article}>
    {#if lesson}<div class="crumb">{lesson.section} · Lesson {index + 1} of {LESSONS.length}</div>{/if}
    {@html html}
    {#if lesson}
      <nav class="pager">
        {#if index > 0}
          <button class="pg" onclick={() => editor.lessonStep(-1)}><small>Previous</small><span><i class="ti ti-arrow-left"></i>{LESSONS[index - 1].title}</span></button>
        {:else}<span></span>{/if}
        {#if index < LESSONS.length - 1}
          <button class="pg next" onclick={() => editor.lessonStep(1)}><small>Next</small><span>{LESSONS[index + 1].title}<i class="ti ti-arrow-right"></i></span></button>
        {/if}
      </nav>
    {/if}
  </article>
</div>

<style>
  .reader-scroll { position: absolute; inset: 0; overflow: auto; background: var(--code-bg); }
  .md { max-width: 720px; margin: 0 auto; padding: 32px 32px 60px; font-size: 14.5px; line-height: 1.7; color: var(--text); user-select: text; }
  .crumb { font-size: 11px; color: var(--ai-bright); font-family: var(--mono); letter-spacing: .08em; text-transform: uppercase; margin-bottom: 8px; }
  .md :global(h1) { font-size: 30px; line-height: 1.2; margin: 4px 0 18px; letter-spacing: -0.01em; }
  .md :global(h2) { font-size: 20px; margin: 30px 0 10px; padding-bottom: 6px; border-bottom: 1px solid var(--line-2); }
  .md :global(h3) { font-size: 16px; margin: 22px 0 8px; }
  .md :global(p) { margin: 10px 0; color: #d6def5; }
  .md :global(ul), .md :global(ol) { margin: 10px 0 10px 22px; }
  .md :global(ul) { list-style: disc; }
  .md :global(ol) { list-style: decimal; }
  .md :global(li) { margin: 4px 0; color: #d6def5; }
  .md :global(a) { color: var(--blue-bright); text-decoration: underline; text-underline-offset: 2px; }
  .md :global(strong) { color: #fff; }
  .md :global(code) { font-family: var(--mono); font-size: 0.88em; background: var(--bg-3); padding: 1px 5px; border-radius: 4px; color: var(--blue-flash); }
  .md :global(pre) { margin: 0; padding: 14px 16px; overflow: auto; background: var(--bg-0); border-radius: 0 0 var(--r-md) var(--r-md); font-family: var(--mono); font-size: 13px; line-height: 1.6; }
  .md :global(pre code) { background: none; padding: 0; color: var(--text); font-size: inherit; }
  .md :global(> pre) { border-radius: var(--r-md); border: 1px solid var(--line-2); margin: 14px 0; }
  .md :global(.code-block) { margin: 16px 0; border: 1px solid var(--line-2); border-radius: var(--r-md); overflow: hidden; box-shadow: var(--card-raise); }
  .md :global(.code-actions) { display: flex; justify-content: flex-end; gap: 6px; padding: 6px 8px; background: var(--bg-2); border-bottom: 1px solid var(--line); }
  .md :global(.code-actions button) { display: inline-flex; align-items: center; gap: 5px; height: 24px; padding: 0 10px; border-radius: 6px; border: 1px solid var(--line-2); background: var(--bg-3); color: var(--text-2); font-size: 11.5px; }
  .md :global(.code-actions .fragment) { display: inline-flex; align-items: center; gap: 5px; height: 24px; padding: 0 8px; color: var(--text-3); font-size: 11.5px; cursor: help; }
  .md :global(.code-actions button:hover) { color: var(--text); border-color: var(--ai-edge); }
  .md :global(.code-actions button[data-action='try']) { color: #fff; border-color: transparent; background: linear-gradient(150deg, var(--ai-bright), var(--ai-mid)); }
  .md :global(blockquote) { margin: 14px 0; padding: 10px 14px; border-left: 3px solid var(--ai); background: var(--ai-glow-sm); border-radius: 0 var(--r-md) var(--r-md) 0; }
  .md :global(blockquote p) { margin: 4px 0; }
  .md :global(table) { border-collapse: collapse; margin: 14px 0; width: 100%; font-size: 13px; }
  .md :global(th), .md :global(td) { border: 1px solid var(--line-2); padding: 6px 10px; text-align: left; vertical-align: top; }
  .md :global(th) { background: var(--bg-3); color: var(--text); }
  .md :global(hr) { border: none; border-top: 1px solid var(--line-2); margin: 24px 0; }
  .md :global(img) { max-width: 100%; border-radius: var(--r-md); }
  .pager { display: flex; justify-content: space-between; gap: 12px; margin-top: 40px; padding-top: 20px; border-top: 1px solid var(--line-2); }
  .pg { display: flex; flex-direction: column; gap: 2px; padding: 10px 14px; border-radius: var(--r-md); border: 1px solid var(--line-2); background: var(--bg-2); text-align: left; max-width: 48%; color: var(--text); }
  .pg.next { text-align: right; margin-left: auto; align-items: flex-end; }
  .pg:hover { border-color: var(--ai-edge); box-shadow: 0 0 16px var(--ai-glow-sm); }
  .pg small { font-size: 11px; color: var(--text-3); }
  .pg span { display: flex; align-items: center; gap: 6px; font-size: 13.5px; }
</style>
