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

function normalized(value: string) {
  return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

function songKey(track: Track) {
  const title = normalized(track.title).replace(/ [—–] /g, ' - ');
  const artist = normalized(track.artist);
  return title.includes(' - ') ? title : artist + ' - ' + title;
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

function seedsFor(likes: Track[], favorites: Track[], history: Track[]) {
  const sc = likes.filter(t => t.provider === 'soundcloud' && !t.yandexUrl);
  const ym = likes.filter(t => t.yandexUrl || (t.provider === 'yandex' && t.artist.trim() && t.artist !== 'Яндекс Музыка'));
  // Отбираем отдельно, иначе длинный список SoundCloud вытеснит все лайки Яндекса.
  const seeds = [choose(sc), choose(ym), choose(favorites)].filter(Boolean);
  if (!sc.length && !ym.length) {
    const recent = choose(history.slice(0, 8));
    if (recent) seeds.push(recent);
  }
  const artists = new Set(seeds.map(t => normalized(t.artist)));
  const other = [...sc, ...ym].filter(t => !artists.has(normalized(t.artist)));
  if (seeds.length < 3 && other.length) seeds.push(choose(other));
  return freshTracks(seeds, [], []);
}

/** Поднимаем лучшие совпадения. Остальные треки артиста не вытесняют подборку второго сервиса. */
function rank(tracks: Track[], likes: Track[]) {
  const weights = new Map<string, number>();
  for (const track of likes) {
    const key = normalized(track.artist);
    if (key) weights.set(key, (weights.get(key) ?? 0) + 1);
  }
  const ranked = tracks.map(track => {
    const artist = normalized(track.artist);
    const key = weights.has(artist) ? artist : songKey(track).split(' - ')[0];
    const score = weights.get(key) ?? 0;
    weights.delete(key);
    return { track, score };
  });
  return ranked.sort((a, b) => b.score - a.score).map(item => item.track);
}

async function personalTracks({ likes, history, favorites = [], previous, excluded, skipped }: Request) {
  const avoid = [...excluded, ...skipped];
  const known = [...likes, ...history, ...previous];
  const usable = freshTracks(likes, [], avoid).filter(t => t.provider !== 'local');
  const playable = (list: Track[]) => freshTracks(list, [], avoid).filter(t => t.provider === 'soundcloud');
  const seeds = seedsFor(usable, playable(favorites), playable([...history, ...previous.slice().reverse()]));
  // В поиске SoundCloud используем только имя исполнителя из публичных лайков Яндекса.
  const related = await mix(seeds.map(track => track.provider === 'yandex'
    ? soundcloud.search(track.artist.trim(), 24)
    : relatedTracks(track, 24)));
  const songs = new Set(known.filter(t => t.provider !== 'local').map(songKey));
  const fresh = (list: Track[]) => freshTracks(list, known, avoid).filter(t => !songs.has(songKey(t)));
  const personal = rank(fresh(related), usable);
  return { personal, fresh };
}

export async function suggestions({ history, likes, favorites, excluded }: Suggestions) {
  const rated = [...history, ...likes].filter(t => favorites.includes(waveKey(t)));
  const { personal, fresh } = await personalTracks({
    history, likes, favorites: rated, excluded, previous: [], skipped: new Set(),
  });
  if (personal.length >= 8) return personal.slice(0, 8);

  // Для новой библиотеки предлагаем несколько жанров и не отправляем названия локальных файлов.
  const genres = ['indie pop', 'melodic house', 'jazz instrumental', 'lofi hip hop', 'alternative rock', 'soul'];
  const start = Math.floor(Math.random() * genres.length);
  const queries = [0, 1, 2].map(n => genres[(start + n) % genres.length]);
  const discovery = await mix(queries.map(query => soundcloud.search(query, 12)));
  if (!personal.length && !discovery.length) throw new ProviderError('Не удалось получить предложения', 'network');
  return fresh([...personal, ...discovery]).slice(0, 8);
}

export async function waveBatch(request: Request) {
  const { personal, fresh } = await personalTracks(request);
  if (personal.length) return personal.slice(0, 8);
  const candidates = fresh(await homeFeed(40));
  if (!candidates.length) throw new ProviderError('Волна не нашла новых треков', 'unavailable');
  const start = Math.floor(Math.random() * candidates.length);
  return [...candidates.slice(start), ...candidates.slice(0, start)].slice(0, 8);
}
