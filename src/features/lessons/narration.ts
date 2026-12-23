import { createAudioPlayer, preload, type AudioPlayer, type AudioStatus } from 'expo-audio';
import { Image } from 'expo-image';

/**
 * Lesson narration on expo-audio: one player per lesson screen, its source replaced per scene.
 * Never throws: a clip that can't load or play reports `error`, and the player falls back to the
 * scene's `duration_ms` (API.md "Lessons").
 */

export type NarrationEvent = 'started' | 'ended' | 'error';

export interface Narration {
  /** Load `uri` (replacing the clip before) and start it when `autoplay`. */
  load(uri: string, autoplay: boolean): void;
  play(): void;
  pause(): void;
  /** Stop and unload the clip (a scene without narration, or leaving). */
  stop(): void;
  release(): void;
  subscribe(listener: (event: NarrationEvent) => void): () => void;
}

export function createNarration(): Narration {
  let player: AudioPlayer | null = null;
  let loaded = false;
  const listeners = new Set<(event: NarrationEvent) => void>();
  const emit = (event: NarrationEvent) => listeners.forEach((l) => l(event));

  const ensure = (): AudioPlayer | null => {
    if (player) return player;
    try {
      player = createAudioPlayer(null);
      player.addListener('playbackStatusUpdate', (status: AudioStatus) => {
        if (!loaded) return;
        if (status.error) emit('error');
        else if (status.didJustFinish) emit('ended');
        else if (status.playing) emit('started');
      });
      return player;
    } catch {
      return null;
    }
  };

  const safely = (fn: (p: AudioPlayer) => unknown) => {
    const p = player;
    if (!p) return;
    try {
      const out = fn(p);
      // Web: `play()` may hand back a rejected promise (autoplay blocked).
      if (out && typeof (out as Promise<unknown>).catch === 'function') {
        (out as Promise<unknown>).catch(() => emit('error'));
      }
    } catch {
      emit('error');
    }
  };

  return {
    load(uri, autoplay) {
      const p = ensure();
      if (!p) {
        emit('error');
        return;
      }
      loaded = true;
      safely((pl) => pl.replace({ uri }));
      if (autoplay) safely((pl) => pl.play());
    },
    play() {
      if (loaded) safely((p) => p.play());
    },
    pause() {
      if (loaded) safely((p) => p.pause());
    },
    stop() {
      if (!loaded) return;
      loaded = false;
      safely((p) => p.pause());
    },
    release() {
      loaded = false;
      listeners.clear();
      const p = player;
      player = null;
      try {
        p?.remove();
      } catch {
        // already gone
      }
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/** Warm the caches for an upcoming scene (best effort; failures are ignored). */
export function prefetchScene(scene: { image_url: string | null; audio_url: string | null }) {
  if (scene.image_url && !scene.image_url.startsWith('data:')) {
    Image.prefetch(scene.image_url).catch(() => undefined);
  }
  if (scene.audio_url) {
    try {
      const out: unknown = preload({ uri: scene.audio_url });
      if (out && typeof (out as Promise<void>).catch === 'function') {
        (out as Promise<void>).catch(() => undefined);
      }
    } catch {
      // not supported here
    }
  }
}
