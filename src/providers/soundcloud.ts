import type { MusicProvider, StreamQuality, Track } from './types.ts';
import { ProviderError } from './types.ts';

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const API = 'https://api-v2.soundcloud.com';
const CLIENT_ID_TTL_MS = 60 * 60 * 1000;
const ALL_MUSIC_GENRE = 'soundcloud:genres:all-music';

let clientIdCache: { value: string; at: number } | null = null;
let pendingClient: Promise<string> | undefined;

/**
 * SoundCloud не выдаёт анонимный ключ через API: он лежит в бандле веб-плеера.
 * Ключ живёт неделями, но кэшируем на час, чтобы не тянуть бандл на каждый запрос.
 */
async function getClientId(): Promise<string> {
  if (clientIdCache && Date.now() - clientIdCache.at < CLIENT_ID_TTL_MS) {
    return clientIdCache.value;
  }

  // При старте лайки и несколько подборок используют общий запрос конфигурации.
  pendingClient ??= loadClientId().finally(() => { pendingClient = undefined; });
  return pendingClient;
}

async function loadClientId(): Promise<string> {
  const home = await fetch('https://soundcloud.com/', { headers: { 'User-Agent': UA } });
  if (!home.ok) throw new ProviderError(`soundcloud home ${home.status}`, 'network');
  const html = await home.text();

  const scripts = [...html.matchAll(/src="(https:\/\/a-v2\.sndcdn\.com\/assets\/[^"]+\.js)"/g)].map(
    (m) => m[1],
  );

  for (const src of scripts) {
    const res = await fetch(src, { headers: { 'User-Agent': UA } });
    if (!res.ok) continue;
    const match = /client_id\s*[:=]\s*"([A-Za-z0-9]{32})"/.exec(await res.text());
    if (match) {
      clientIdCache = { value: match[1], at: Date.now() };
      return match[1];
    }
  }

  throw new ProviderError('SoundCloud client_id не найден в бандле', 'parse');
}

type ScTrack = {
  id: number;
  title: string;
  permalink_url: string;
  duration?: number;
  full_duration?: number;
  streamable?: boolean;
  artwork_url?: string | null;
  downloadable?: boolean;
  has_downloads_left?: boolean;
  access?: string;
  policy?: string;
  user?: { username?: string; avatar_url?: string };
  media?: { transcodings?: ScTranscoding[] };
};

type ScTranscoding = {
  snipped?: boolean;
  url: string;
  preset?: string;
  format: { protocol: string };
};

type Json = Record<string, unknown>;

async function getJson(url: string, signal?: AbortSignal): Promise<Json> {
  const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal })
    .catch(() => { throw new ProviderError('Нет соединения с SoundCloud', 'network'); });
  if (res.status === 401 || res.status === 403) {
    if (url.includes('client_id=')) clientIdCache = null;
    throw new ProviderError(`soundcloud ${res.status}`, 'auth');
  }
  if (res.status === 404) throw new ProviderError('soundcloud 404', 'unavailable');
  if (!res.ok) throw new ProviderError(`soundcloud ${res.status}`, 'network');
  return res.json().catch(() => { throw new ProviderError('Некорректный ответ SoundCloud', 'parse'); });
}

function asScTrack(value: unknown): ScTrack | null {
  if (!value || typeof value !== 'object') return null;
  const track = value as ScTrack;
  if (
    typeof track.id !== 'number' ||
    typeof track.title !== 'string' ||
    typeof track.permalink_url !== 'string'
  ) {
    return null;
  }
  return track;
}

function isBlocked(track: ScTrack): boolean {
  const formats = track.media?.transcodings;
  return track.policy === 'BLOCK' || track.policy === 'SNIP' || track.access === 'blocked' ||
    track.access === 'preview' || track.streamable === false ||
    (track.duration != null && track.duration <= 31000 && (track.full_duration ?? 0) > 60000) ||
    (Array.isArray(formats) && !formats.some(isFullStream));
}

function isFullStream(item: ScTranscoding) {
  return !item.snipped && item.format?.protocol?.includes('hls') && !!item.url;
}

export function offersOriginal(track: Track) {
  return track.provider === 'soundcloud' && !!track.downloadable && !track.blocked && /^\d+$/.test(track.id);
}

export async function originalUrl(track: Track) {
  if (!offersOriginal(track)) throw new ProviderError('Скачивание недоступно', 'unavailable');
  const cid = await getClientId();
  const data = await getJson(`${API}/tracks/${track.id}/download?client_id=${cid}`);
  const url = data.redirectUri;
  if (typeof url !== 'string' || !/^https:\/\/[^/]+\//i.test(url)) {
    throw new ProviderError('SoundCloud не вернул ссылку на оригинал', 'parse');
  }
  return url;
}

function toTrack(track: ScTrack): Track {
  // SoundCloud отдаёт обложки в -large; t500x500 заметно лучше в полноэкранном плеере.
  const artwork = track.artwork_url ?? track.user?.avatar_url ?? undefined;
  return {
    provider: 'soundcloud',
    id: String(track.id),
    title: track.title,
    artist: track.user?.username ?? 'SoundCloud',
    artwork: artwork ? artwork.replace('-large', '-t500x500') : undefined,
    durationMs: track.duration,
    url: track.permalink_url,
    downloadable: track.downloadable === true && track.has_downloads_left !== false,
    blocked: isBlocked(track) || undefined,
  };
}

async function searchTracks(query: string, limit = 15, offset = 0): Promise<Track[]> {
  const cid = await getClientId();
  const data = await getJson(
    `${API}/search/tracks?q=${encodeURIComponent(query)}&client_id=${cid}&limit=${limit}&offset=${offset}`,
  );
  const collection = Array.isArray(data.collection) ? data.collection : [];
  // Blocked-треки не выкидываем: интерфейс обязан показать строку disabled.
  return collection
    .map(asScTrack)
    .filter((track): track is ScTrack => track !== null)
    .map(toTrack);
}

/**
 * Чарты по жанру. С 2026 SoundCloud отвечает 404 на все жанры, кроме all-music,
 * поэтому падаем на поиск по названию жанра — экран не остаётся пустым.
 */
export async function charts(genre: string, query: string, limit = 20): Promise<Track[]> {
  const cid = await getClientId();
  try {
    const data = await getJson(
      `${API}/charts?kind=trending&genre=${encodeURIComponent(genre)}&client_id=${cid}&limit=${limit}`,
    );
    const collection = Array.isArray(data.collection) ? data.collection : [];
    const tracks = collection
      .map((entry) => asScTrack((entry as { track?: unknown })?.track))
      .filter((track): track is ScTrack => track !== null);
    if (tracks.length > 0) return tracks.map(toTrack);
  } catch (error) {
    if (!(error instanceof ProviderError) || !['network', 'unavailable'].includes(error.kind)) throw error;
  }
  return searchTracks(query, limit);
}

/** Убираем метки из ссылки «Поделиться». В настройках остаётся только адрес профиля. */
export function profileLink(value: string) {
  const link = value.trim().split(/[?#]/)[0];
  const profile = link.match(/^(?:https?:\/\/)?(?:(?:www|m)\.)?soundcloud\.com\/([\w-]+)(?:\/likes)?\/?$/i);
  if (profile) return 'https://soundcloud.com/' + profile[1];
  const short = link.match(/^https:\/\/on\.soundcloud\.com\/([\w-]+)\/?$/i);
  if (short) return 'https://on.soundcloud.com/' + short[1];
  throw new ProviderError('Укажите ссылку на профиль SoundCloud', 'parse');
}

async function resolveProfile(value: string, signal?: AbortSignal) {
  const link = profileLink(value);
  if (!link.startsWith('https://on.soundcloud.com/')) return link;
  const res = await fetch(link, { signal, headers: { 'User-Agent': UA } })
    .catch(() => { throw new ProviderError('Не удалось открыть короткую ссылку', 'network'); });
  if (!res.ok || !res.url) throw new ProviderError('Проверьте ссылку на профиль', 'unavailable');
  return profileLink(res.url);
}

export async function publicLikes(value: string, signal?: AbortSignal, limit = Infinity): Promise<Track[]> {
  const link = await resolveProfile(value, signal);
  const cid = await getClientId().catch(error => {
    if (error instanceof ProviderError) throw error;
    throw new ProviderError('Нет соединения с SoundCloud', 'network');
  });
  const user = await getJson(`${API}/resolve?url=${encodeURIComponent(link)}&client_id=${cid}`, signal);
  if (user.kind !== 'user' || typeof user.id !== 'number') {
    throw new ProviderError('По ссылке нет профиля SoundCloud', 'unavailable');
  }
  const result = new Map<string, Track>();
  const cursors = new Set<string>();
  let offset = '';
  do {
    cursors.add(offset);
    const url = `${API}/users/${user.id}/track_likes?client_id=${cid}&limit=${Math.min(200, limit)}${offset}`;
    const page = await getJson(url, signal);
    if (!Array.isArray(page.collection)) throw new ProviderError('Нет списка лайков', 'parse');
    for (const item of page.collection) {
      const sc = asScTrack(item?.track ?? item);
      if (!sc) continue;
      const track = toTrack(sc);
      result.set(track.id, track);
      if (result.size >= limit) break;
    }
    // Используем только курсор, все запросы должны остаться на API SoundCloud.
    const cursor = typeof page.next_href === 'string' && page.next_href.match(/[?&]offset=([^&#]+)/)?.[1];
    offset = cursor ? '&offset=' + cursor : '';
  } while (offset && !cursors.has(offset) && result.size < limit);
  return [...result.values()];
}

/** Запасной набор для волны без истории и лайков. */
export async function homeFeed(limit = 8): Promise<Track[]> {
  return charts(ALL_MUSIC_GENRE, 'trending music', limit);
}

function streamCandidates(transcodings: ScTranscoding[], quality: StreamQuality) {
  const presets = quality === 'economy' ? ['aac_96k'] : ['aac_160k', 'abr_sq', 'aac_96k'];
  const rank = (item: ScTranscoding) => {
    const index = presets.indexOf(item.preset ?? '');
    return index < 0 ? presets.length : index;
  };
  return transcodings.filter(isFullStream)
    .sort((a, b) => rank(a) - rank(b));
}

export async function relatedTracks(seed: Track, limit = 24): Promise<Track[]> {
  if (seed.provider !== 'soundcloud') return [];
  const cid = await getClientId();
  const data = await getJson(
    `${API}/tracks/${encodeURIComponent(seed.id)}/related?client_id=${cid}&limit=${limit}`,
  );
  if (!Array.isArray(data.collection)) throw new ProviderError('Нет данных о похожих треках', 'parse');
  return data.collection.map(asScTrack).filter((t): t is ScTrack => !!t).map(toTrack);
}

export const soundcloud: MusicProvider = {
  id: 'soundcloud',
  isReady: () => true,

  search: searchTracks,

  async streamUrl(track, quality = 'high') {
    if (track.blocked) throw new ProviderError('Трек недоступен в источнике', 'unavailable');
    const cid = await getClientId();
    const data = await getJson(`${API}/tracks/${track.id}?client_id=${cid}`);
    const full = asScTrack(data);
    if (!full) throw new ProviderError('Некорректный ответ о треке', 'parse');
    if (isBlocked(full)) throw new ProviderError('Трек недоступен в источнике', 'unavailable');
    // У доступного трека отдельное качество иногда возвращает 404.
    for (const candidate of streamCandidates(full.media?.transcodings ?? [], quality)) {
      try {
        const resolved = await getJson(`${candidate.url}?client_id=${cid}`);
        if (typeof resolved.url === 'string' && resolved.url) return resolved.url;
        throw new ProviderError('пустой ответ на transcoding', 'parse');
      } catch (error) {
        if (!(error instanceof ProviderError) || error.kind !== 'unavailable') throw error;
      }
    }
    throw new ProviderError('нет доступного потока', 'unavailable');
  },
};
