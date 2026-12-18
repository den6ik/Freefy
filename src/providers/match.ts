import { soundcloud } from './soundcloud.ts';
import { ProviderError, type Track } from './types.ts';

function clean(value: string) {
  return value.normalize('NFKC').toLowerCase().replace(/ё/g, 'е').replace(/['’ʼ]/g, '')
    .replace(/\b(official audio|official video|official music video|lyrics|original mix|original version)\b/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

// Пары букв сохраняют сходство при опечатках и лишних пробелах.
function pairs(value: string) {
  const text = value.replace(/ /g, '');
  const result = new Set<string>();
  for (let i = 1; i < text.length; i++) result.add(text.slice(i - 1, i + 1));
  return result;
}

function similarity(title: string, expected: Set<string>, name: string) {
  if (name === title) return 1;
  const actual = pairs(name);
  let shared = 0;
  for (const pair of expected) if (actual.has(pair)) shared++;
  const ratio = shared ? 2 * shared / (expected.size + actual.size) : 0;
  // У коротких названий даже пометка (Remix) резко уменьшает долю общих пар.
  return (' ' + name + ' ').includes(' ' + title + ' ') ? Math.max(0.75, ratio) : ratio;
}

function rankMatches(track: Track, candidates: Track[]) {
  const artist = track.artist === 'Яндекс Музыка' ? '' : clean(track.artist);
  const lead = clean(track.artist.split(', ')[0]);
  const title = clean(track.title);
  const expected = pairs(title);
  const ranked: { track: Track; exact: boolean; score: number }[] = [];
  if (!title) return ranked;
  for (const candidate of candidates) {
    if (candidate.blocked || candidate.provider !== 'soundcloud') continue;
    const name = clean(candidate.title);
    const uploader = clean(candidate.artist);
    const exactArtist = !!artist && (uploader === artist || uploader === lead);
    // У перезаливов исполнитель может стоять с любой стороны названия.
    const credit = artist && name !== title && [artist, lead].find(a => a && (name.startsWith(a + ' ') || name.endsWith(' ' + a)));
    const song = !credit ? name : name.startsWith(credit + ' ') ? name.slice(credit.length + 1) : name.slice(0, -credit.length - 1);
    const likeness = similarity(title, expected, song);
    if (!likeness) continue;
    const delta = track.durationMs && candidate.durationMs
      ? Math.abs(track.durationMs - candidate.durationMs) : undefined;
    const exact = !!(exactArtist || credit) && song === title && (delta === undefined || delta <= 8000);
    const duration = delta === undefined ? 0 : 1 / (1 + delta / 8000);
    const preview = (track.durationMs ?? 0) > 60000 && (candidate.durationMs ?? Infinity) <= 31000;
    if (preview || likeness < 0.4) continue;
    const score = (exact ? 2 : 0) + likeness + (exactArtist ? 0.1 : credit ? 0.08 : 0)
      + duration * 0.05;
    ranked.push({ track: candidate, exact, score });
  }
  return ranked.sort((a, b) => b.score - a.score);
}

export function bestMatch(track: Track, candidates: Track[]) {
  return rankMatches(track, candidates)[0]?.track;
}

function versionTitle(title: string, artist: string) {
  // В SoundCloud загрузчик часто указывает исполнителя и название в одном поле.
  const tag = /[(\[][^)\]]*\b(remix|mix|edit|version|cover|bootleg|slowed|sped up|live|lyrics|official|feat)\b[^)\]]*[)\]]/gi;
  const base = title.replace(tag, '')
    .replace(/\s+[-–—]\s+[^–—]*\b(remix|edit|mix|cover|slowed|sped up)\s*$/i, '').trim();
  const separator = /\s+[-–—]\s+/;
  const [left, right] = base.split(separator);
  if (!right) return base || title;
  if (clean(right) === clean(artist) || tag.test(title.split(separator)[0])) return left;
  return right;
}

export async function versionPage(track: Track, offset = 0) {
  const original = { ...track, ...track.yandexQuery };
  const title = versionTitle(original.title, original.artist);
  const queries = [...new Set([title, original.title === title ? original.artist + ' ' + title : original.title, title + ' remix'])];
  const limit = 50;
  const pages = await Promise.allSettled(queries.map(query => soundcloud.search(query, limit, offset)));
  const candidates = new Map<string, Track>();
  let more = false;
  let failed = false;
  for (const page of pages) {
    if (page.status === 'rejected') { failed = true; continue; }
    if (page.value.length === limit) more = true;
    for (const item of page.value) {
      if (item.id !== track.id && !item.blocked) candidates.set(item.id, item);
    }
  }
  if (!candidates.size && failed) throw new ProviderError('Не удалось загрузить версии', 'network');
  const ranked = rankMatches({ ...original, title }, [...candidates.values()]);
  return { tracks: ranked.map(item => item.track), next: more ? offset + limit : undefined, failed };
}

export async function findSoundCloudTrack(track: Track, excludeId?: string): Promise<Track | undefined> {
  if (!clean(track.title)) return;
  const artist = track.artist === 'Яндекс Музыка' ? '' : track.artist.trim();
  const query = artist ? artist + ' ' + track.title : track.title;
  const search = async (value: string) => rankMatches(track,
    (await soundcloud.search(value, 30)).filter(item => item.id !== excludeId))[0];
  const first = await search(query);
  if (!artist || first?.exact) return first?.track;
  const second = await search(track.title);
  return second && (!first || second.score > first.score) ? second.track : first?.track;
}

export async function playbackTrack(track: Track): Promise<Track> {
  if (track.provider !== 'yandex') return track;
  const found = await findSoundCloudTrack(track);
  if (!found) throw new ProviderError('Не найдено в SoundCloud', 'unavailable');
  return found;
}
