import { soundcloud } from './soundcloud.ts';
import { ProviderError, type Track } from './types.ts';

function clean(value: string) {
  return value.normalize('NFKC').toLowerCase().replace(/ё/g, 'е')
    .replace(/\b(official audio|official video|official music video|lyrics|original mix)\b/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

export function bestMatch(track: Track, candidates: Track[]) {
  const artist = clean(track.artist);
  const lead = clean(track.artist.split(', ')[0]);
  const title = clean(track.title);
  if (!title || !artist || track.artist === 'Яндекс Музыка') return;
  let best: Track | undefined;
  let score = -1;
  for (const candidate of candidates) {
    if (candidate.blocked || candidate.provider !== 'soundcloud') continue;
    const name = clean(candidate.title);
    const uploader = clean(candidate.artist);
    const exactArtist = uploader === artist || uploader === lead;
    // У загрузчиков название часто уже содержит исполнителя. Не удаляем пометки remix/live.
    const full = name === artist + ' ' + title || name === lead + ' ' + title;
    if (!full && !(name === title && exactArtist)) continue;
    const delta = track.durationMs && candidate.durationMs
      ? Math.abs(track.durationMs - candidate.durationMs) : undefined;
    if (delta !== undefined && delta > 8000) continue;
    const rank = (exactArtist ? 2 : 0) + (delta === undefined ? 0 : 1 - delta / 10000);
    if (rank > score) {
      score = rank;
      best = candidate;
    }
  }
  return best;
}

export async function playbackTrack(track: Track): Promise<Track> {
  if (track.provider !== 'yandex') return track;
  const candidates = await soundcloud.search(track.artist + ' ' + track.title, 30);
  const found = bestMatch(track, candidates);
  if (!found) throw new ProviderError('Не найдено в SoundCloud', 'unavailable');
  return found;
}
