// Sound and video: play(@sound) for effects, and boxes that hold `audio:` / `video:`.
//
// Vi draws no player and no controls: `audio:` holds a sound (nothing on screen), `video:` shows the
// frames. play(box), pause(box) and stop(box) control them; loop: and volume: are attributes.
// Sources are assets (@jump.mp3 compiles to require(...)) or http(s) URLs.

import { createAudioPlayer, useAudioPlayer, type AudioPlayer } from 'expo-audio';
import { useVideoPlayer, VideoView } from 'expo-video';
import React, { useEffect } from 'react';
import { isRef, matches } from './refs';
import { warnOnce } from './store';
import type { Ref } from './types';

type Source = number | { uri: string };

/** An asset (require(...) gives a number) or a URL; anything else warns once. */
export function mediaSource(v: unknown, what: string): Source | null {
  if (v === undefined || v === null || v === '' || v === false) return null;
  if (typeof v === 'number') return v;
  // URLs, and bundled assets on the web (require() gives a server path like '/assets/?unstable_path=…').
  if (typeof v === 'string' && /^(https?:|file:|data:|blob:|\/)/.test(v)) return { uri: v };
  if (typeof v === 'object' && v && 'uri' in v) return v as { uri: string };
  warnOnce(`media:${what}:${String(v)}`, `${what}: "${String(v)}" is not a sound or video (use \\assets\\name.mp3 or a URL)`);
  return null;
}

// ── play(sound) ─────────────────────────────────────────
const live = new Set<AudioPlayer>();
/** Short sounds overlap (a jump and a point at once); beyond this many the oldest stops. */
const MAX_AT_ONCE = 8;

/**
 * play(@sound) plays a sound effect once, start to finish (or again and again with `loop`); several can
 * play at the same time. play(box) plays (or carries on with) the sound or video that box holds.
 */
export function play(v: unknown, mode?: unknown): void {
  if (isRef(v)) {
    const hits = held(v);
    if (hits.length === 0) warnOnce(`play:${v.path}`, `play(${v.path}): that container holds no audio or video`);
    for (const h of hits) h.play();
    return;
  }
  const loop = mode === true || String(mode ?? '').toLowerCase() === 'loop';
  const src = mediaSource(v, 'play()');
  if (src === null) return;
  try {
    if (live.size >= MAX_AT_ONCE) {
      const oldest = live.values().next().value;
      if (oldest) done(oldest);
    }
    const p = createAudioPlayer(src);
    live.add(p);
    if (loop) p.loop = true;
    const sub = p.addListener('playbackStatusUpdate', (s) => {
      if (s.didJustFinish) {
        sub.remove();
        done(p);
      }
    });
    p.play();
  } catch (e) {
    warnOnce(`play:${String(e)}`, `play(): could not play the sound: ${e instanceof Error ? e.message : String(e)}`);
  }
}

/** pause() with no box (the whole game): pause what is playing, and remember it for play(). */
let pausedAll: Array<() => void> = [];
export function pauseEverything(): void {
  pausedAll = [];
  for (const p of live) {
    if (p.playing) {
      p.pause();
      pausedAll.push(() => p.play());
    }
  }
  for (const h of boxes.values()) {
    if (h.playing()) {
      h.pause();
      pausedAll.push(() => h.play());
    }
  }
}

/** play() with no box: carry on with what pause() stopped. */
export function resumeAll(): void {
  const list = pausedAll;
  pausedAll = [];
  for (const f of list) f();
}

/** stop(sounds): stop every sound effect and every box's sound. */
export function stopSounds(): void {
  for (const p of [...live]) done(p);
  for (const h of boxes.values()) if (h.kind === 'audio') h.stop();
}

/** pause(box): pause the sound or video a box holds (play(box) carries on). */
export function pause(v: unknown): void {
  if (!isRef(v)) {
    warnOnce('pause:what', 'pause() needs a container that holds audio or video, e.g. pause(clip)');
    return;
  }
  for (const h of held(v)) h.pause();
}

/** stop(box): stop the box's sound or video and go back to the start. */
export function stopMedia(v: Ref): void {
  for (const h of held(v)) h.stop();
}

function done(p: AudioPlayer): void {
  live.delete(p);
  try {
    p.remove();
  } catch {
    // already released
  }
}

// ── boxes that hold audio / video ───────────────────────
interface Held { kind: 'audio' | 'video'; base: string; play(): void; pause(): void; stop(): void; playing(): boolean }
const boxes = new Map<string, Held>();

function held(r: Ref): Held[] {
  const key = r.path;
  const out: Held[] = [];
  for (const [full, h] of boxes) if (matches(full, key) || matches(h.base, key)) out.push(h);
  return out;
}

interface MediaProps { source: Source; full: string; base: string; loop: boolean; volume: number }

/** volume: 0–100 → 0–1 (100 when not set). */
export function mediaVolume(v: unknown): number {
  if (v === undefined || v === null) return 1;
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(100, Math.max(0, n)) / 100 : 1;
}

/** audio: a sound held by the box. Nothing on screen; play(box) / pause(box) / stop(box). */
export function AudioContent({ source, full, base, loop, volume }: MediaProps): null {
  const player = useAudioPlayer(source);
  useEffect(() => {
    player.loop = loop;
    player.volume = volume;
  }, [player, loop, volume]);
  useEffect(() => {
    const h: Held = {
      kind: 'audio', base,
      play: () => {
        if (player.duration > 0 && player.currentTime >= player.duration - 0.05) void player.seekTo(0);
        player.play();
      },
      pause: () => player.pause(),
      stop: () => { player.pause(); void player.seekTo(0); },
      playing: () => player.playing,
    };
    boxes.set(full, h);
    return () => { if (boxes.get(full) === h) boxes.delete(full); };
  }, [player, full, base]);
  return null;
}

/** video: the frames, with no controls; play(box) / pause(box) / stop(box). */
export function VideoContent({ source, full, base, loop, volume, fill }: MediaProps & { fill: boolean }): React.JSX.Element {
  const player = useVideoPlayer(source as never);
  useEffect(() => {
    player.loop = loop;
    player.volume = volume;
  }, [player, loop, volume]);
  useEffect(() => {
    const h: Held = {
      kind: 'video', base,
      play: () => player.play(),
      pause: () => player.pause(),
      stop: () => { player.pause(); player.currentTime = 0; },
      playing: () => player.playing,
    };
    boxes.set(full, h);
    return () => { if (boxes.get(full) === h) boxes.delete(full); };
  }, [player, full, base]);
  return (
    <VideoView player={player} nativeControls={false} contentFit="contain"
      style={fill ? { flex: 1, alignSelf: 'stretch' } : { alignSelf: 'stretch', aspectRatio: 16 / 9 }} />
  );
}
