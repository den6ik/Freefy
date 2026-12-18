import { findSoundCloudTrack } from '../providers/match.ts';
import { ProviderError, type Track } from '../providers/types.ts';
import type { YandexList } from '../providers/yandexPublic.ts';
import type { Versions } from './likes.ts';

export async function matchYandexList(
  list: YandexList, signal: AbortSignal, previous: Track[], progress: (list: YandexList) => void,
  versions: Versions = {},
): Promise<YandexList> {
  const known = new Map(previous.map(track => [track.yandexUrl, track]));
  const tracks: Track[] = [];
  let skipped = list.skipped;
  // Сначала показываем первые результаты, затем реже обновляем библиотеку и рекомендации.
  let nextUpdate = 2;
  for (let i = 0; i < list.tracks.length; i += 2) {
    if (signal.aborted) break;
    const batch = await Promise.all(list.tracks.slice(i, i + 2).map(async original => {
      const cached = (list.likes && versions[original.url]) || known.get(original.url);
      if (cached) return cached;
      // Доступность записи в Яндексе не определяет доступность версии в SoundCloud.
      const found = await findSoundCloudTrack(original).catch(reason => {
        // Ошибка 404 у SoundCloud относится к записи, а не ко всему плейлисту Яндекса.
        if (reason instanceof ProviderError && reason.kind === 'unavailable') return;
        throw reason;
      });
      const { title, artist, durationMs } = original;
      return found && { ...found, yandexUrl: original.url, yandexQuery: { title, artist, durationMs } };
    }));
    if (signal.aborted) break;
    for (const track of batch) {
      if (track) tracks.push(track);
      else skipped++;
    }
    if (!previous.length && tracks.length >= nextUpdate && i + 2 < list.tracks.length) {
      progress({ ...list, tracks: tracks.slice(), skipped });
      nextUpdate *= 4;
    }
  }
  return { ...list, tracks, skipped };
}
