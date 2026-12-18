import type { AudioPlayer } from 'expo-audio';
import type { Track } from '../providers/types.ts';

export type TrackCommand = 'next' | 'previous' | 'like' | 'download';
type AndroidPlayer = {
  addListener(event: 'freefyTrack', handler: (command: TrackCommand) => void): { remove(): void };
};

// Событие добавлено только в Android-сборку Freefy патчем expo-audio.
export function listenForTracks(player: AudioPlayer, handler: (command: TrackCommand) => void) {
  const subscription = (player as AudioPlayer & AndroidPlayer).addListener('freefyTrack', handler);
  return () => subscription.remove();
}

export function createSystemMedia(android: boolean) {
  let active: AudioPlayer | undefined;

  function clear() {
    try {
      active?.clearLockScreenControls();
    } catch {
      // При размонтировании Expo уже мог освободить плеер.
    }
    active = undefined;
  }

  function show(player: AudioPlayer, track: Track, actions?: { liked: boolean; canDownload: boolean; durationMs?: number }) {
    const metadata = { title: track.title, artist: track.artist, artworkUrl: track.artwork, ...actions };
    try {
      // Сохраняем токен MediaSession при смене потока, чтобы оболочка не убирала островок.
      if (android && active === player) {
        player.updateLockScreenMetadata(metadata);
        return;
      }
      clear();
      const options = android ? { showNextTrack: true, showPreviousTrack: true, isLiveStream: false } : undefined;
      player.setActiveForLockScreen(true, metadata, options);
      active = player;
    } catch {
      // Недоступность системных кнопок не должна прерывать воспроизведение.
      clear();
    }
  }

  return { show, clear };
}
