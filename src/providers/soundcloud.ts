import type { MusicProvider, Track } from './types.ts';
import { ProviderError } from './types.ts';

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const API = 'https://api-v2.soundcloud.com';
const CLIENT_ID_TTL_MS = 60 * 60 * 1000;

let clientIdCache: { value: string; at: number } | null = null;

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
  format: { protocol: 'hls' | 'progressive' | 'hls_aac' | string };
};

async function getJson(url: string): Promise<any> {
  const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
  if (res.status === 401 || res.status === 403) {
    // Протухший client_id — сбрасываем кэш, следующий вызов возьмёт новый.
    clientIdCache = null;
    throw new ProviderError(`soundcloud ${res.status}`, 'auth');
  }
  if (!res.ok) throw new ProviderError(`soundcloud ${res.status}`, 'network');
  return res.json();
}

function toTrack(t: ScTrack): Track {
  return {
    provider: 'soundcloud',
    id: String(t.id),
    title: t.title,
    artist: t.user?.username ?? 'SoundCloud',
    artwork: t.artwork_url ?? t.user?.avatar_url ?? undefined,
    durationMs: t.duration,
    url: t.permalink_url,
  };
}

export const soundcloud: MusicProvider = {
  id: 'soundcloud',
  isReady: () => true,

  async search(query, limit = 20) {
    const cid = await getClientId();
    const url = `${API}/search/tracks?q=${encodeURIComponent(query)}&client_id=${cid}&limit=${limit}`;
    const data = await getJson(url);
    const items: ScTrack[] = data?.collection ?? [];
    return items
      .filter((t) => t.policy !== 'BLOCK' && t.access !== 'blocked')
      .map(toTrack);
  },

  async streamUrl(track) {
    const cid = await getClientId();
    const full: ScTrack = await getJson(`${API}/tracks/${track.id}?client_id=${cid}`);
    const transcodings = full.media?.transcodings ?? [];

    // Прогрессивных потоков SoundCloud больше не отдаёт — берём HLS (ExoPlayer его играет).
    const chosen =
      transcodings.find((t) => t.format.protocol === 'hls' && t.preset?.startsWith('aac')) ??
      transcodings.find((t) => t.format.protocol === 'hls');

    if (!chosen) throw new ProviderError('нет доступного потока (трек закрыт)', 'unavailable');

    const resolved = await getJson(`${chosen.url}?client_id=${cid}`);
    if (!resolved?.url) throw new ProviderError('пустой ответ на transcoding', 'parse');
    return resolved.url as string;
  },
};
