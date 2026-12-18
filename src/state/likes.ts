import type { Track } from '../providers/types.ts';

export function mergeLikes(own: Track[], soundcloud: Track[], yandex: Track[]): Track[] {
  const seen = new Set<string>();
  const result: Track[] = [];
  function add(track: Track) {
    if (track.blocked) return;
    const id = track.provider + ':' + (track.provider === 'yandex' ? track.id.split(':')[0] : track.id);
    if (seen.has(id)) return;
    seen.add(id);
    result.push(track);
  }

  own.forEach(add);
  // Общей даты лайка нет, поэтому сохраняем порядок каждого сервиса и чередуем записи.
  for (let i = 0; i < Math.max(soundcloud.length, yandex.length); i++) {
    if (soundcloud[i]) add(soundcloud[i]);
    if (yandex[i]) add(yandex[i]);
  }
  return result;
}
