import type { MusicProvider, Track } from './types.ts';
import { ProviderError } from './types.ts';

const API = 'https://api.music.yandex.net';

/**
 * Неофициальный API Яндекс.Музыки: нужен OAuth-токен аккаунта.
 * Токен приходит из настроек приложения, а не хардкодится.
 */
let token: string | null = null;

export function configureYandex(oauthToken: string | null) {
  token = oauthToken?.trim() || null;
}

function authHeaders(): Record<string, string> {
  if (!token) throw new ProviderError('нет токена Яндекса', 'auth');
  return { Authorization: `OAuth ${token}`, Accept: 'application/json' };
}

type YmTrack = {
  id: number | string;
  realId?: number | string;
  title: string;
  durationMs?: number;
  available?: boolean;
  artists?: { name: string }[];
  albums?: { id: number | string; coverUri?: string }[];
};

function coverUri(raw?: string): string | undefined {
  if (!raw) return undefined;
  return `https://${raw.replace('%%', '600x600')}`;
}

function toTrack(t: YmTrack): Track {
  const albumId = t.albums?.[0]?.id;
  const trackId = t.realId ?? t.id;
  return {
    provider: 'yandex',
    id: albumId ? `${trackId}:${albumId}` : String(trackId),
    title: t.title,
    artist: t.artists?.map((a) => a.name).join(', ') || 'Яндекс Музыка',
    artwork: coverUri(t.albums?.[0]?.coverUri),
    durationMs: t.durationMs,
    url: albumId
      ? `https://music.yandex.ru/album/${albumId}/track/${trackId}`
      : `https://music.yandex.ru/track/${trackId}`,
  };
}

async function getJson(url: string): Promise<any> {
  const res = await fetch(url, { headers: authHeaders() });
  if (res.status === 401 || res.status === 403) throw new ProviderError('токен отклонён', 'auth');
  if (!res.ok) throw new ProviderError(`yandex ${res.status}`, 'network');
  return res.json();
}

function xmlField(xml: string, name: string): string {
  const m = new RegExp(`<${name}>([^<]+)</${name}>`).exec(xml);
  if (!m) throw new ProviderError(`в ответе нет <${name}>`, 'parse');
  return m[1];
}

export const yandex: MusicProvider = {
  id: 'yandex',
  isReady: () => token !== null,

  async search(query, limit = 20) {
    const data = await getJson(
      `${API}/search?text=${encodeURIComponent(query)}&type=track&page=0&nocorrect=false`,
    );
    const items: YmTrack[] = data?.result?.tracks?.results ?? [];
    return items.filter((t) => t.available !== false).slice(0, limit).map(toTrack);
  },

  async streamUrl(track) {
    // download-info отдаёт несколько вариантов; берём mp3 с максимальным битрейтом.
    const infos: { codec: string; bitrate: number; downloadInfoUrl: string }[] = await getJson(
      `${API}/tracks/${track.id}/download-info`,
    );
    const mp3 = infos
      .filter((i) => i.codec === 'mp3')
      .sort((a, b) => b.bitrate - a.bitrate)[0];
    if (!mp3) throw new ProviderError('нет mp3-варианта', 'unavailable');

    const res = await fetch(mp3.downloadInfoUrl, { headers: authHeaders() });
    if (!res.ok) throw new ProviderError(`download-info ${res.status}`, 'network');
    const xml = await res.text();

    // Ссылка подписывается полями host/path/ts/s из XML и живёт ограниченное время.
    return `https://${xmlField(xml, 'host')}/get-mp3/${xmlField(xml, 's')}/${xmlField(
      xml,
      'ts',
    )}${xmlField(xml, 'path')}`;
  },
};
