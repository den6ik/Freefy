import type { Track } from '../providers/types.ts';

export function originalUrl(track: Track) {
  if (track.provider !== 'soundcloud' || !track.downloadable || track.blocked || !/^\d+$/.test(track.id)) return;
  return 'https://api.soundcloud.com/tracks/' + track.id + '/download';
}

export function directAudio(value: string): Track {
  const url = new URL(value.trim());
  if (url.protocol !== 'https:' || url.username || url.password || !/\.(mp3|aac|m4a|wav|flac|ogg)$/i.test(url.pathname)) {
    throw new Error('Нужна прямая HTTPS-ссылка на аудиофайл');
  }
  // В истории и библиотеке не сохраняем временные подписи ссылок.
  const source = url.origin + url.pathname;
  const name = decodeURIComponent(url.pathname.split('/').pop()!);
  return { provider: 'local', url: source, id: source, title: name.replace(/\.[^.]+$/, ''), artist: url.hostname };
}

export function audioFormat(data: string) {
  const bytes = atob(data);
  if (bytes.startsWith('ID3')) return 'mp3';
  if (bytes.startsWith('fLaC')) return 'flac';
  if (bytes.startsWith('OggS')) return 'ogg';
  if (bytes.startsWith('RIFF') && bytes.slice(8, 12) === 'WAVE') return 'wav';
  if (bytes.slice(4, 8) === 'ftyp') return 'm4a';
  if (bytes.charCodeAt(0) === 255 && (bytes.charCodeAt(1) & 224) === 224) {
    return (bytes.charCodeAt(1) & 6) === 0 ? 'aac' : 'mp3';
  }
}
