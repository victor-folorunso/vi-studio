<script lang="ts">
  /** Learn sidebar: lessons grouped by section, with read check marks and progress. */
  import { SECTIONS, LESSONS } from '$lib/learn/lessons';
  import { learn } from '$lib/stores/learn.svelte';
  import { editor } from '$lib/stores/editor.svelte';

  const activeLesson = $derived(editor.activeTab?.kind === 'lesson' ? editor.activeTab.lessonId : null);
  const pct = $derived(Math.round((learn.readCount / LESSONS.length) * 100));
</script>

<div class="learn">
  <div class="progress">
    <div class="ptext"><span>Your progress</span><b>{learn.readCount} / {LESSONS.length}</b></div>
    <div class="bar"><div class="fill" style="width:{pct}%"></div></div>
    <button class="btn primary" onclick={() => editor.openLesson(learn.last ?? LESSONS[0].id)}>
      <i class="ti ti-player-play"></i>{learn.readCount ? 'Continue learning' : 'Start learning'}
    </button>
  </div>
  <div class="list" role="list">
    {#each SECTIONS as s (s.name)}
      <h4>{s.name}</h4>
      {#each s.lessons as l (l.id)}
        <div class="lesson" class:active={activeLesson === l.id} role="listitem">
          <button class="check" class:done={learn.read[l.id]} aria-label={learn.read[l.id] ? 'Mark as unread' : 'Mark as read'} title={learn.read[l.id] ? 'Read (click to mark unread)' : 'Mark as read'} onclick={() => learn.toggleRead(l.id)}>
            <i class="ti {learn.read[l.id] ? 'ti-circle-check-filled' : 'ti-circle'}"></i>
          </button>
          <button class="lmain" onclick={() => editor.openLesson(l.id)}>
            <span class="title">{l.title}</span>
            <span class="summary">{l.summary}</span>
          </button>
        </div>
      {/each}
    {/each}
  </div>
</div>

<style>
  .learn { flex: 1; display: flex; flex-direction: column; min-height: 0; }
  .progress { padding: 10px 12px 12px; display: flex; flex-direction: column; gap: 8px; border-bottom: 1px solid var(--line); }
  .ptext { display: flex; justify-content: space-between; font-size: 11.5px; color: var(--text-2); }
  .ptext b { color: var(--text); font-family: var(--mono); font-weight: 500; }
  .bar { height: 5px; border-radius: 3px; background: var(--bg-4); overflow: hidden; }
  .fill { height: 100%; background: linear-gradient(90deg, var(--ai-mid), var(--ai-bright)); box-shadow: 0 0 8px var(--ai-glow); transition: width .4s var(--ease-out-expo); }
  .progress .btn { justify-content: center; }
  .list { flex: 1; overflow: auto; padding: 4px 0 20px; }
  h4 { font-family: var(--font); font-size: 10.5px; text-transform: uppercase; letter-spacing: .08em; color: var(--text-3); padding: 12px 12px 4px; }
  .lesson { display: flex; align-items: flex-start; gap: 2px; padding: 0 8px 0 6px; }
  .lesson:hover { background: rgba(255,255,255,0.025); }
  .lesson.active { background: rgba(124,58,237,0.16); }
  .check { background: none; border: none; color: var(--text-3); font-size: 15px; padding: 6px 4px; }
  .check.done { color: var(--green); }
  .lmain { flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: flex-start; gap: 1px; padding: 5px 0; background: none; border: none; text-align: left; }
  .title { font-size: 12.5px; color: var(--text); }
  .summary { font-size: 11px; color: var(--text-3); line-height: 1.4; }
</style>
