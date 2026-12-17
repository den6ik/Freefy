import assert from 'node:assert/strict';
import { bestMatch, playbackTrack } from '../src/providers/match.ts';
import { soundcloud } from '../src/providers/soundcloud.ts';
import type { Track } from '../src/providers/types.ts';

const original: Track = { provider: 'yandex', id: '1:2', title: 'Всё', artist: 'Иван', durationMs: 180000, url: 'https://music.yandex.ru/track/1' };
const song: Track = { ...original, provider: 'soundcloud', id: '45', title: 'Все', url: 'https://soundcloud.com/ivan/song' };
const upload = { ...song, title: 'ИВАН — Все (Official Audio)', artist: 'Label' };
assert.equal(bestMatch(original, [upload]), upload);
assert.equal(bestMatch(original, [upload, song]), song);
assert.equal(bestMatch(original, [
  { ...song, artist: 'Другой' }, { ...song, title: 'Все (Remix)' },
  { ...song, durationMs: 31000 }, { ...song, blocked: true },
]), undefined);
soundcloud.search = async query => {
  assert.equal(query, 'Иван Всё');
  return [song];
};
assert.equal(await playbackTrack(original), song);
soundcloud.search = async () => [];
await assert.rejects(playbackTrack(original), /Не найдено в SoundCloud/);
assert.equal(await playbackTrack(song), song);
console.log('Проверено сопоставление треков Яндекса с SoundCloud');
