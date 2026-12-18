import assert from 'node:assert/strict';
import { loadYandexList, parseYandexLink } from '../src/providers/yandexPublic.ts';
import { soundcloud } from '../src/providers/soundcloud.ts';
import { ProviderError } from '../src/providers/types.ts';
import { matchYandexList } from '../src/state/yandexImport.ts';

const original = globalThis.fetch;
const base = 'https://music.yandex.ru';
const uuid = '11111111-2222-3333-4444-555555555555';
const likes = base + '/playlists/lk.' + uuid;
const playlist = base + '/playlists/' + uuid;
assert.deepEqual(parseYandexLink('  ' + likes + '/?utm_medium=copy#share '), {
  url: likes, path: '/playlist/lk.' + uuid, likes: true,
});
assert.equal(parseYandexLink(base + '/users/test.name/playlists/3').likes, true);
assert.equal(parseYandexLink('https://music.yandex.kz/iframe/playlist/test/14').url, base + '/users/test/playlists/14');
for (const bad of [base + '/track/1', base + '/users/%2e%2e/playlists/3',
  base + '/users/name%2Fetc/playlists/3', base + '.example.org/playlists/' + uuid,
  'https://music.yandex.ru@host.example/playlists/' + uuid, 'https://example.org']) {
  assert.throws(() => parseYandexLink(bad), { kind: 'parse' });
}

const entry = (id: number) => ({ track: {
  id, title: 'Трек ' + id, artists: [{ name: 'Исполнитель' }], available: id !== 2, albums: [{ id: 8 }],
} });
const list = { visibility: 'public', title: 'Подборка', kind: 42, tracks: [entry(1), entry(2)] };
const calls: URL[] = [];
const replies: Response[] = [];
try {
  globalThis.fetch = async (input, init) => {
    const url = new URL(String(input));
    assert.equal(url.origin, 'https://api.music.yandex.ru');
    assert.equal(init?.credentials, 'omit');
    assert.equal(new Headers(init?.headers).get('authorization'), null);
    assert.equal(url.searchParams.has('utm_medium'), false);
    calls.push(url);
    const response = replies.shift();
    assert.ok(response);
    return response;
  };
  replies.push(Response.json({ result: { ...list, pager: { page: 0, perPage: 2, total: 4 } } }),
    Response.json({ result: { ...list, tracks: [{}, entry(3)], pager: { page: 1, perPage: 2, total: 4 } } }));
  const result = await loadYandexList(likes + '?utm_medium=copy');
  assert.equal(result.likes, true);
  assert.deepEqual(result.tracks.map(t => t.id), ['1:8', '2:8', '3:8']);
  assert.equal(result.tracks[0].url, base + '/album/8/track/1');
  assert.equal(result.tracks[1].blocked, true);
  assert.equal(result.skipped, 1);
  const searches: string[] = [];
  soundcloud.search = async query => {
    searches.push(query);
    if (query.endsWith('3')) return [];
    const id = query.slice(-1);
    return [{ provider: 'soundcloud', artist: 'Исполнитель', title: 'Трек ' + id + (id === '2' ? ' Remix' : ''),
      id, url: 'https://soundcloud.com/test/' + id }];
  };
  const signal = new AbortController().signal;
  const picked = { ...result.tracks[0], provider: 'soundcloud' as const, id: 'chosen', yandexUrl: result.tracks[0].url };
  const saved = await matchYandexList({ ...result, tracks: [result.tracks[0]] }, signal, [], assert.fail,
    { [result.tracks[0].url]: picked });
  assert.deepEqual(saved.tracks, [picked]);
  assert.equal(searches.length, 0);
  const updates: number[] = [];
  const matched = await matchYandexList(result, signal, [], page => updates.push(page.tracks.length));
  assert.deepEqual(updates, [2]);
  assert.deepEqual(matched.tracks.map(t => t.title), ['Трек 1', 'Трек 2 Remix']);
  assert.ok(matched.tracks.every(t => t.provider === 'soundcloud' && !t.blocked));
  assert.equal(matched.tracks[1].yandexUrl, result.tracks[1].url);
  assert.equal(matched.skipped, 2);
  searches.length = 0;
  assert.deepEqual(await matchYandexList(result, signal, matched.tracks, assert.fail), matched);
  assert.deepEqual(searches, ['Исполнитель Трек 3', 'Трек 3']);
  searches.length = 0;
  await matchYandexList(result, AbortSignal.abort(), [], assert.fail);
  assert.deepEqual(searches, []);
  soundcloud.search = async () => { throw new ProviderError('404', 'unavailable'); };
  assert.deepEqual(await matchYandexList(result, signal, matched.tracks, assert.fail), matched);
  soundcloud.search = async () => { throw new ProviderError('offline', 'network'); };
  await assert.rejects(matchYandexList(result, signal, [], assert.fail), { kind: 'network' });
  assert.deepEqual(calls.map(url => url.searchParams.get('page')), ['0', '1']);

  replies.push(Response.json({ result: { ...list, tracks: [], pager: { page: 0, total: 0, perPage: 0 } } }));
  assert.deepEqual((await loadYandexList(playlist)).tracks, []);
  replies.push(Response.json({ result: list }));
  assert.equal((await loadYandexList(base + '/users/test/playlists/42')).likes, false);
  assert.equal(calls.at(-1)?.pathname, '/users/test/playlists/42');
  const before = calls.length;
  for (const status of [401, 403, 404]) {
    replies.push(new Response(null, { status }));
    await assert.rejects(loadYandexList(playlist), { kind: 'unavailable' });
  }
  replies.push(Response.json({ result: { ...list, visibility: 'private' } }), Response.json({ result: {} }));
  await assert.rejects(loadYandexList(playlist), { kind: 'unavailable' });
  await assert.rejects(loadYandexList(playlist), { kind: 'parse' });
  await assert.rejects(loadYandexList(playlist, AbortSignal.abort()), { kind: 'network' });
  assert.equal(calls.length, before + 5);
  assert.equal(replies.length, 0);
  console.log('Проверены публичные ссылки Яндекса, страницы, порядок, приватность, ошибки и отмена');
} finally {
  globalThis.fetch = original;
}
