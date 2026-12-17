import { local } from './local.ts';
import { soundcloud } from './soundcloud.ts';
import { ProviderError, type StreamQuality } from './types.ts';
import type { MusicProvider, ProviderId, Track } from './types.ts';

export * from './types.ts';
export { soundcloud, charts } from './soundcloud.ts';
export { local } from './local.ts';

type PlayableSource = Exclude<ProviderId, 'yandex'>;
const providers: Record<PlayableSource, MusicProvider> = { soundcloud, local };

export function streamUrl(track: Track, quality: StreamQuality) {
  if (track.provider === 'yandex') throw new ProviderError('Откройте трек в Яндекс Музыке.', 'unavailable');
  if (track.localUri) return local.streamUrl(track, quality);
  return providers[track.provider].streamUrl(track, quality);
}

export type SearchResult = { provider: ProviderId; tracks: Track[]; error?: string };

/**
 * Ищем во всех включённых источниках параллельно.
 * Один упавший провайдер не ломает выдачу остальных — ошибка едет рядом с результатом.
 */
export async function searchAll(
  query: string,
  enabled: PlayableSource[],
  limit = 15,
): Promise<SearchResult[]> {
  const tasks = enabled.map(async (id): Promise<SearchResult> => {
    try {
      return { provider: id, tracks: await providers[id].search(query, limit) };
    } catch (error) {
      return { provider: id, tracks: [], error: (error as Error).message };
    }
  });
  return Promise.all(tasks);
}
