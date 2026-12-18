import type { Track } from '../providers/types.ts';

export type Versions = Record<string, Track>;

function likeKey(track: Track) {
  // При новом импорте Яндекса автоматический подбор может найти другой ID SoundCloud.
  return track.yandexUrl ?? track.provider + ':' + track.id;
}

export function replaceLike(own: Track[], imported: Track[], versions: Versions, from: Track, to: Track) {
  const same = (track: Track) => track.provider === from.provider && track.id === from.id;
  const next = { ...versions };
  let changed = false;
  for (const original of imported) {
    const key = likeKey(original);
    if (!same(versions[key] ?? original)) continue;
    if (original.id === to.id && !original.yandexUrl) delete next[key];
    else next[key] = { ...to, yandexUrl: original.yandexUrl, yandexQuery: original.yandexQuery };
    changed = true;
  }
  if (!changed && !own.some(same)) return;
  const likes = own.map(track => same(track) ? to : track);
  const unique = new Map(likes.map(track => [track.provider + ':' + track.id, track]));
  return { likes: [...unique.values()], versions: next };
}

export function mergeLikes(own: Track[], soundcloud: Track[], yandex: Track[], versions: Versions = {}): Track[] {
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
    if (soundcloud[i]) add(versions[likeKey(soundcloud[i])] ?? soundcloud[i]);
    if (yandex[i]) add(versions[likeKey(yandex[i])] ?? yandex[i]);
  }
  return result;
}
