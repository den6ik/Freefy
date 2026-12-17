import assert from 'node:assert/strict';
import { audioFormat, directAudio, originalUrl } from '../src/state/offline.ts';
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
assert.equal(originalUrl(song), undefined);
assert.equal(originalUrl({ ...song, downloadable: true }), 'https://api.soundcloud.com/tracks/123/download');
assert.equal(originalUrl({ ...song, blocked: true, downloadable: true }), undefined);
assert.equal(await streamUrl({ ...song, localUri: 'file:///saved.mp3' }, 'high'), 'file:///saved.mp3');
console.log('Проверены прямые ссылки, доступность оригинала и локальное воспроизведение');
