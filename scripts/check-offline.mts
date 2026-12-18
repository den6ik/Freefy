import assert from 'node:assert/strict';
import { audioFormat, directAudio } from '../src/state/offline.ts';
import { offersOriginal, originalUrl, soundcloud } from '../src/providers/soundcloud.ts';
import { streamUrl } from '../src/providers/index.ts';

const file = directAudio('https://example.org/My%20Song.mp3?signature=test');
assert.equal(file.title, 'My Song');
assert.equal(file.url, 'https://example.org/My%20Song.mp3');
assert.throws(() => directAudio('https://example.org/blocked.m3u8'));
assert.throws(() => directAudio('file:///example.mp3'));
assert.equal(audioFormat(btoa('ID3')), 'mp3');
assert.equal(audioFormat(btoa('RIFF1234WAVE')), 'wav');
assert.equal(audioFormat(btoa('<html>')), undefined);
const song = { ...file, provider: 'soundcloud' as const, id: '123' };
const allowed = { ...song, downloadable: true };
assert.equal(offersOriginal(song), false);
assert.equal(offersOriginal(allowed), true);
assert.equal(offersOriginal({ ...allowed, blocked: true }), false);
await assert.rejects(originalUrl(song), { kind: 'unavailable' });
const previous = globalThis.fetch;
const download = 'https://example.org/song.wav?temporary=1';
const raw = { id: 123, title: 'Song', permalink_url: song.url };
const snippet = { snipped: true, url: 'https://example.org/preview', format: { protocol: 'hls' } };
const responses = [
  Response.json({ redirectUri: download }), Response.json({}), new Response(null, { status: 401 }),
];
try {
  globalThis.fetch = async input => {
    const url = new URL(String(input));
    if (url.hostname === 'soundcloud.com') return new Response('<script src="https://a-v2.sndcdn.com/assets/test.js">');
    if (url.hostname === 'a-v2.sndcdn.com') return new Response('client_id:"' + 'x'.repeat(32) + '"');
    if (url.pathname === '/search/tracks') return Response.json({ collection: [
      { ...raw, policy: 'SNIP' }, { ...raw, access: 'preview' }, { ...raw, streamable: false },
      { ...raw, duration: 30000, full_duration: 200000 }, { ...raw, media: { transcodings: [snippet] } },
      { ...raw, media: { transcodings: [snippet, { ...snippet, snipped: false }] } },
    ] });
    assert.equal(url.pathname, '/tracks/123/download');
    assert.ok(url.searchParams.has('client_id'));
    return responses.shift()!;
  };
  assert.deepEqual((await soundcloud.search('test')).map(t => !!t.blocked), [true, true, true, true, true, false]);
  assert.equal(await originalUrl(allowed), download);
  await assert.rejects(originalUrl(allowed), { kind: 'parse' });
  await assert.rejects(originalUrl(allowed), { kind: 'auth' });
} finally {
  globalThis.fetch = previous;
}
assert.equal(await streamUrl({ ...song, localUri: 'file:///saved.mp3' }, 'high'), 'file:///saved.mp3');
console.log('Проверены прямые ссылки, доступность оригинала и локальное воспроизведение');
