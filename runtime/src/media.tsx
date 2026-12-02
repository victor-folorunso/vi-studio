// Sound and video: play(sound), audio_content and video_content.
//
// Sources are asset paths (\assets\jump.mp3 compiles to require(...)) or http(s) URLs.

import { Ionicons } from '@expo/vector-icons';
import { createAudioPlayer, useAudioPlayer, useAudioPlayerStatus, type AudioPlayer } from 'expo-audio';
import { useVideoPlayer, VideoView } from 'expo-video';
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { warnOnce } from './store';

type Source = number | { uri: string };

/** An asset (require(...) gives a number) or a URL; anything else warns once. */
export function mediaSource(v: unknown, what: string): Source | null {
  if (v === undefined || v === null || v === '' || v === false) return null;
  if (typeof v === 'number') return v;
  // URLs, and bundled assets on the web (require() gives a server path like '/assets/?unstable_path=…').
  if (typeof v === 'string' && /^(https?:|file:|data:|blob:|\/)/.test(v)) return { uri: v };
  if (typeof v === 'object' && v && 'uri' in v) return v as { uri: string };
  warnOnce(`media:${what}:${String(v)}`, `${what}: "${String(v)}" is not a sound or video (use \\\\assets\\\\name.mp3 or a URL)`);
  return null;
}

// ── play(sound) ─────────────────────────────────────────
const live = new Set<AudioPlayer>();
/** Short sounds overlap (a jump and a point at once); beyond this many the oldest stops. */
const MAX_AT_ONCE = 8;

/** Play a sound once, start to finish. Several sounds can play at the same time. */
export function play(v: unknown): void {
  const src = mediaSource(v, 'play()');
  if (src === null) return;
  try {
    if (live.size >= MAX_AT_ONCE) {
      const oldest = live.values().next().value;
      if (oldest) done(oldest);
    }
    const p = createAudioPlayer(src);
    live.add(p);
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

function done(p: AudioPlayer): void {
  live.delete(p);
  try {
    p.remove();
  } catch {
    // already released
  }
}

// ── audio_content: a small player ───────────────────────
const clock = (s: number) => {
  const t = Math.max(0, Math.floor(s || 0));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};

export function AudioContent({ source, color }: { source: Source; color?: string }): React.JSX.Element {
  const player = useAudioPlayer(source);
  const st = useAudioPlayerStatus(player);
  const tint = color ?? '#007AFF';
  const frac = st.duration > 0 ? Math.min(1, st.currentTime / st.duration) : 0;
  const toggle = () => {
    if (st.playing) player.pause();
    else {
      if (st.duration > 0 && st.currentTime >= st.duration - 0.05) void player.seekTo(0);
      player.play();
    }
  };
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, alignSelf: 'stretch', minHeight: 44 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={st.playing ? 'Pause' : 'Play'} onPress={toggle}
        style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: tint, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={st.playing ? 'pause' : 'play'} size={18} color="#FFFFFF" style={st.playing ? undefined : { marginLeft: 2 }} />
      </Pressable>
      <View style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: 'rgba(120,120,128,0.25)', overflow: 'hidden' }}>
        <View style={{ width: `${frac * 100}%`, height: 4, backgroundColor: tint }} />
      </View>
      <Text style={{ fontSize: 13, color: '#8E8E93', fontVariant: ['tabular-nums'] }}>
        {clock(st.currentTime)}{st.duration > 0 ? ` / ${clock(st.duration)}` : ''}
      </Text>
    </View>
  );
}

// ── video_content ───────────────────────────────────────
export function VideoContent({ source, fill }: { source: Source; fill: boolean }): React.JSX.Element {
  const player = useVideoPlayer(source as never);
  return (
    <VideoView player={player} nativeControls contentFit="contain"
      style={fill ? { flex: 1, alignSelf: 'stretch' } : { alignSelf: 'stretch', aspectRatio: 16 / 9 }} />
  );
}
