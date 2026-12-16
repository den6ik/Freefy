import type { MusicProvider, StreamQuality, Track } from './types.ts';
import { ProviderError } from './types.ts';

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const API = 'https://api-v2.soundcloud.com';
const CLIENT_ID_TTL_MS = 60 * 60 * 1000;
const ALL_MUSIC_GENRE = 'soundcloud:genres:all-music';

let clientIdCache: { value: string; at: number } | null = null;
let oauthToken: string | null = null;

/** Токен нужен только для лайков и персонального потока. */
export function configureSoundcloud(options: { oauthToken?: string | null }) {
  oauthToken = options.oauthToken?.trim() || null;
}

/**
 * SoundCloud не выдаёт анонимный ключ через API: он лежит в бандле веб-плеера.
 * Ключ живёт неделями, но кэшируем на час, чтобы не тянуть бандл на каждый запрос.
 */
async function getClientId(): Promise<string> {
  if (clientIdCache && Date.now() - clientIdCache.at < CLIENT_ID_TTL_MS) {
    return clientIdCache.value;
  }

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
  artwork_url?: string | null;
  access?: string;
  policy?: string;
  user?: { username?: string; avatar_url?: string };
  media?: { transcodings?: ScTranscoding[] };
};

type ScTranscoding = {
  url: string;
  preset?: string;
  format: { protocol: string };
};

type Json = Record<string, unknown>;

async function getJson(url: string): Promise<Json> {
  const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
  if (res.status === 401 || res.status === 403) {
    if (url.includes('client_id=')) clientIdCache = null;
    throw new ProviderError(`soundcloud ${res.status}`, 'auth');
  }
  if (!res.ok) throw new ProviderError(`soundcloud ${res.status}`, 'network');
  return (await res.json()) as Json;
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
  return track.policy === 'BLOCK' || track.access === 'blocked';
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
    blocked: isBlocked(track) || undefined,
  };
}

async function searchTracks(query: string, limit: number): Promise<Track[]> {
  const cid = await getClientId();
  const data = await getJson(
    `${API}/search/tracks?q=${encodeURIComponent(query)}&client_id=${cid}&limit=${limit}`,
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
    if (!(error instanceof ProviderError) || error.kind !== 'network') throw error;
  }
  return searchTracks(query, limit);
}

async function meCollection(path: string, limit: number): Promise<Track[]> {
  if (!oauthToken) throw new ProviderError('нет токена SoundCloud', 'auth');
  const data = await getJson(`${API}${path}?oauth_token=${encodeURIComponent(oauthToken)}&limit=${limit}`);
  const collection = Array.isArray(data.collection) ? data.collection : [];
  return collection
    .map((entry) => {
      const item = entry as { track?: unknown; origin?: unknown };
      // likes: collection[].track, activities: collection[].origin, иногда сам трек.
      return asScTrack(item.track ?? item.origin ?? entry);
    })
    .filter((track): track is ScTrack => track !== null)
    .map(toTrack);
}

/** Лайки пользователя — требуют OAuth-токена. */
export function likes(limit = 200): Promise<Track[]> {
  return meCollection('/me/likes/tracks', limit);
}

/** «Моя волна»: с токеном — персональный поток, без — тренды. */
export async function homeFeed(limit = 8): Promise<Track[]> {
  if (oauthToken) {
    try {
      const personal = await meCollection('/me/activities/tracks', limit);
      if (personal.length > 0) return personal;
    } catch {
      // Протухший токен не должен оставлять главную пустой — показываем тренды.
    }
  }
  return charts(ALL_MUSIC_GENRE, 'trending music', limit);
}

function pickTranscoding(
  transcodings: ScTranscoding[],
  quality: StreamQuality,
): ScTranscoding | undefined {
  const hls = transcodings.filter((item) => item.format.protocol.includes('hls'));
  const presets = quality === 'economy' ? ['aac_96k'] : ['aac_160k', 'abr_sq'];
  for (const preset of presets) {
    const found = hls.find((item) => item.preset === preset);
    if (found) return found;
  }
  return hls[0];
}

export const soundcloud: MusicProvider = {
  id: 'soundcloud',
  isReady: () => true,

  search: searchTracks,

  async streamUrl(track, quality = 'high') {
    const cid = await getClientId();
    const data = await getJson(`${API}/tracks/${track.id}?client_id=${cid}`);
    const full = asScTrack(data);
    const transcodings = full?.media?.transcodings ?? [];
    const chosen = pickTranscoding(transcodings, quality);

    // Прогрессивных потоков SoundCloud больше не отдаёт — берём HLS (ExoPlayer его играет).
    if (!chosen) throw new ProviderError('нет доступного потока (трек закрыт)', 'unavailable');

    const resolved = await getJson(`${chosen.url}?client_id=${cid}`);
    if (typeof resolved.url !== 'string') {
      throw new ProviderError('пустой ответ на transcoding', 'parse');
    }
    return resolved.url;
  },
};
