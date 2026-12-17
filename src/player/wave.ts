import { homeFeed, relatedTracks, soundcloud } from '../providers/soundcloud.ts';
import { ProviderError, type Track } from '../providers/types.ts';

export function waveKey(track: Track) {
  return track.provider + ':' + track.id;
}

export function freshTracks(tracks: Track[], previous: Track[], excluded: string[]) {
  const seen = new Set([...previous.map(waveKey), ...excluded]);
  return tracks.filter(track => {
    const key = waveKey(track);
    if (track.blocked || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

type Request = {
  previous: Track[];
  history: Track[];
  likes: Track[];
  excluded: string[];
  skipped: Set<string>;
  favorites?: Track[];
};

function choose<T>(items: T[]) {
  return items[Math.floor(Math.random() * items.length)];
}

type Suggestions = {
  history: Track[];
  likes: Track[];
  favorites: string[];
  excluded: string[];
};

/** Чередуем источники, чтобы первый исполнитель не занял весь список. */
async function mix(sources: Promise<Track[]>[]) {
  const lists = await Promise.all(sources.map(source => source.catch(() => [])));
  const result: Track[] = [];
  const max = Math.max(0, ...lists.map(list => list.length));
  for (let i = 0; i < max; i++) {
    for (const list of lists) if (list[i]) result.push(list[i]);
  }
  return result;
}

export async function suggestions({ history, likes, favorites, excluded }: Suggestions) {
  const known = [...history, ...likes];
  const allowed = (track: Track) => track.provider === 'soundcloud' && !track.blocked &&
    !excluded.includes(waveKey(track));
  const seeds = [
    choose(known.filter(t => allowed(t) && favorites.includes(waveKey(t)))),
    choose(likes.filter(allowed).slice(0, 30)),
    choose(history.filter(allowed).slice(0, 8)),
  ].filter(Boolean);
  const requests = freshTracks(seeds, [], excluded).map(track => relatedTracks(track, 16));
  const personal = freshTracks(await mix(requests), known, excluded);
  if (personal.length >= 8) return personal.slice(0, 8);

  // Для новой библиотеки предлагаем несколько жанров и не отправляем названия локальных файлов.
  const genres = ['indie pop', 'melodic house', 'jazz instrumental', 'lofi hip hop', 'alternative rock', 'soul'];
  const start = Math.floor(Math.random() * genres.length);
  const queries = [0, 1, 2].map(n => genres[(start + n) % genres.length]);
  const discovery = await mix(queries.map(query => soundcloud.search(query, 12)));
  if (!personal.length && !discovery.length) throw new ProviderError('Не удалось получить предложения', 'network');
  return freshTracks([...personal, ...discovery], known, excluded).slice(0, 8);
}

async function soundcloudBatch({ previous, history, likes, excluded, skipped, favorites = [] }: Request) {
  const avoid = [...excluded, ...skipped];
  const seeds = freshTracks([...likes.slice(0, 20), ...history.slice(0, 12)], [], avoid)
    .filter(track => track.provider === 'soundcloud');
  const liked = freshTracks(favorites, [], avoid).filter(t => t.provider === 'soundcloud');
  const seed = choose(liked) ?? choose(seeds) ?? previous.slice().reverse().find(t =>
    t.provider === 'soundcloud' && !avoid.includes(waveKey(t)));
  if (seed) {
    const related = await relatedTracks(seed).catch(() => []);
    const fresh = freshTracks(related, previous, avoid);
    if (fresh.length) return fresh.slice(0, 8);
  }
  const feed = await homeFeed(40);
  const candidates = freshTracks(feed, previous, avoid);
  if (!candidates.length) return [];
  const start = Math.floor(Math.random() * candidates.length);
  return [...candidates.slice(start), ...candidates.slice(0, start)].slice(0, 8);
}

export async function waveBatch(request: Request) {
  const fresh = await soundcloudBatch(request);
  if (fresh.length) return fresh;
  throw new ProviderError('Волна не нашла новых треков', 'unavailable');
}
