import type { Track } from '../providers/types.ts';

export type RepeatMode = 'off' | 'all' | 'one';

// Пока плеер не начал воспроизведение, можно сменить качество без потери позиции.
export function retryDelay(status: { error?: string | null; isBuffering: boolean; playing: boolean; currentTime: number }) {
  if (status.currentTime > 0) return;
  if (status.error) return 0;
  if (status.isBuffering && status.playing) return 15000;
}

// Подготовка потока занимает время. За это время трек может закончиться или пользователь перемотает назад.
export function overlapSeconds(duration: number, position: number, fade: number) {
  const remaining = duration - position;
  return remaining > 0 && remaining <= fade ? remaining : 0;
}

export function nextIndexFor(length: number, index: number, repeat: RepeatMode) {
  if (!length) return -1;
  if (repeat === 'one') return index;
  if (index + 1 < length) return index + 1;
  return repeat === 'all' ? 0 : -1;
}

// При перемешивании текущий трек остаётся первым, порядок в панели совпадает с воспроизведением.
export function arrange(tracks: Track[], current: Track, shuffle: boolean) {
  const playable = tracks.filter(track => !track.blocked);
  const index = playable.indexOf(current);
  if (!shuffle || index < 0) return { queue: playable, index };
  [playable[0], playable[index]] = [playable[index], playable[0]];
  for (let i = playable.length - 1; i > 1; i--) {
    const j = 1 + Math.floor(Math.random() * i);
    [playable[i], playable[j]] = [playable[j], playable[i]];
  }
  return { queue: playable, index: 0 };
}
