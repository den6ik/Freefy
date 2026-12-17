import assert from 'node:assert/strict';
import { freshTracks, suggestions, waveBatch } from '../src/player/wave.ts';
import type { Track } from '../src/providers/types.ts';
import { swipeDirection } from '../src/ui/swipe.ts';

const tracks: Track[] = ['1', '2', '3', '4'].map(id => ({
  provider: 'soundcloud', id, title: id, artist: id, url: 'https://soundcloud.com/' + id,
}));
const [a, b, c, d] = tracks;
assert.deepEqual(freshTracks([a, b, b, c, { ...d, blocked: true }], [a], ['soundcloud:3']), [b]);
assert.equal(swipeDirection(-72, 10, 0), 'next');
assert.equal(swipeDirection(74, 0, 0), 'previous');
assert.equal(swipeDirection(27, -2, 650), 'previous');
assert.equal(swipeDirection(-28, 1, 150), null);
assert.equal(swipeDirection(-66, -90, -950), null);
assert.equal(swipeDirection(4, 4, 1200), null);

function result(id: number, artist: string, title = 'Трек ' + id) {
  return { id, title, user: { username: artist }, permalink_url: 'https://soundcloud.com/' + id };
}

const requests: string[] = [];
const previousFetch = globalThis.fetch;
globalThis.fetch = async input => {
  const url = new URL(String(input));
  if (url.hostname === 'soundcloud.com') return new Response('<script src="https://a-v2.sndcdn.com/assets/test.js">');
  if (url.hostname === 'a-v2.sndcdn.com') return new Response('client_id:"' + 'x'.repeat(32) + '"');
  const query = url.searchParams.get('q');
  requests.push(query ?? url.pathname);
  if (query === 'Маяк') return Response.json({ collection: [
    result(10, 'Канал', 'Маяк — Свет'), result(11, 'маяк'), result(12, 'Маяк'),
  ] });
  if (url.pathname === '/tracks/1/related') return Response.json({ collection: [
    result(1, 'Город'), result(20, 'Другой'), result(21, 'Город'), result(22, 'Ещё'),
    { ...result(23, 'Город'), policy: 'BLOCK' },
  ] });
  if (url.pathname === '/charts') return Response.json({ collection: [{ track: result(30, 'Тренды') }] });
  return Response.json({ collection: [result(31, 'Жанры')] });
};

try {
  const sc = { ...a, artist: 'Город' };
  const ym: Track = { ...b, provider: 'yandex', artist: 'Маяк', title: 'Свет' };
  const likes = [sc, ym, { ...ym, id: '3', title: 'Ночь' }];
  const request = { likes, history: [d], excluded: ['soundcloud:12'] };
  const home = await suggestions({ ...request, favorites: [] });
  assert.deepEqual(home.map(t => t.id), ['11', '21', '20', '22', '31']);
  assert.ok(requests.includes('/tracks/1/related') && requests.includes('Маяк'));
  assert.ok(!requests.includes('/tracks/4/related'));
  const session = { ...request, previous: [{ ...c, id: '22' }], skipped: new Set(['soundcloud:20']) };
  const wave = await waveBatch(session);
  assert.deepEqual(wave.map(t => t.id), ['11', '21']);
  assert.deepEqual((await waveBatch({ ...session, likes: [ym] })).map(t => t.id), ['11']);
  const empty = { ...session, likes: [], history: [{ ...a, provider: 'local' as const }], previous: [] };
  assert.equal((await waveBatch(empty))[0].id, '30');
  assert.equal((await suggestions({ ...empty, favorites: [] }))[0].id, '31');
} finally {
  globalThis.fetch = previousFetch;
}

console.log('Проверены свайпы, лайки обоих сервисов, порядок, исключения и подборки без лайков');
