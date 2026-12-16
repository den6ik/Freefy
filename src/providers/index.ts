import { local } from './local.ts';
import { soundcloud } from './soundcloud.ts';
import { yandex } from './yandex.ts';
import type { MusicProvider, ProviderId, Track } from './types.ts';

export * from './types.ts';
export { soundcloud, charts, configureSoundcloud, homeFeed, likes } from './soundcloud.ts';
export { yandex, configureYandex } from './yandex.ts';
export { local } from './local.ts';

export const providers: Record<ProviderId, MusicProvider> = { soundcloud, yandex, local };

export type SearchResult = { provider: ProviderId; tracks: Track[]; error?: string };

/**
 * Ищем во всех включённых источниках параллельно.
 * Один упавший провайдер не ломает выдачу остальных — ошибка едет рядом с результатом.
 */
export async function searchAll(
  query: string,
  enabled: ProviderId[],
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
