import assert from 'node:assert/strict';
import { bestMatch, findSoundCloudTrack, playbackTrack } from '../src/providers/match.ts';
import { soundcloud } from '../src/providers/soundcloud.ts';
import type { Track } from '../src/providers/types.ts';

const original: Track = { provider: 'yandex', id: '1:2', title: 'Всё', artist: 'Иван', durationMs: 180000, url: 'https://music.yandex.ru/track/1' };
const song: Track = { ...original, provider: 'soundcloud', id: '45', title: 'Все', url: 'https://soundcloud.com/ivan/song' };
const upload = { ...song, title: 'ИВАН — Все (Official Audio)', artist: 'Label' };
assert.equal(bestMatch(original, [upload]), upload);
assert.equal(bestMatch(original, [upload, song]), song);
const cover = { ...song, artist: 'Другой' };
const reversed = { ...upload, title: 'Всё [Original Version] — Иван' };
assert.equal(bestMatch(original, [cover, reversed]), reversed);
assert.equal(bestMatch(original, [{ ...song, durationMs: 30000 }, cover]), cover);
const remix = { ...upload, title: 'ИВАН — Все (Remix)', durationMs: 210000 };
const typo = { ...song, title: 'Вселена' };
assert.equal(bestMatch(original, [cover, remix, song]), song);
assert.equal(bestMatch(original, [remix, cover, { ...song, blocked: true }]), cover);
assert.equal(bestMatch(original, [typo, remix]), remix);
assert.equal(bestMatch({ ...original, title: 'Вселенная' }, [song, typo]), typo);
assert.equal(bestMatch(original, [original, { ...song, blocked: true }, { ...song, title: 'Лето' }]), undefined);
soundcloud.search = async query => {
  assert.equal(query, 'Иван Всё');
  return [song];
};
assert.equal(await playbackTrack(original), song);
const queries: string[] = [];
soundcloud.search = async query => {
  queries.push(query);
  return query === 'Всё' ? [cover] : [remix];
};
assert.equal(await playbackTrack(original), cover);
assert.deepEqual(queries, ['Иван Всё', 'Всё']);
queries.length = 0;
assert.equal(await findSoundCloudTrack({ ...original, artist: 'Яндекс Музыка' }), cover);
assert.deepEqual(queries, ['Всё']);
soundcloud.search = async query => query === 'Всё' ? [] : [remix];
assert.equal(await findSoundCloudTrack(original), remix);
soundcloud.search = async query => {
  if (query === 'Всё') throw new Error('network');
  return [];
};
await assert.rejects(findSoundCloudTrack(original), /network/);
soundcloud.search = async () => [];
assert.equal(await findSoundCloudTrack(original), undefined);
await assert.rejects(playbackTrack(original), /Не найдено в SoundCloud/);
assert.equal(await playbackTrack(song), song);
console.log('Проверено сопоставление треков Яндекса с SoundCloud');
