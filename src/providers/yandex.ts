import type { Track } from './types.ts';

export type YmTrack = {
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

export function toTrack(t: YmTrack): Track {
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
