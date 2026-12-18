import assert from 'node:assert/strict';
import { profileLink } from '../src/providers/soundcloud.ts';
import { mergeLikes } from '../src/state/likes.ts';
import type { Track } from '../src/providers/types.ts';

const profile = 'https://soundcloud.com/test-user';
assert.equal(profileLink('  https://m.soundcloud.com/test-user/likes?utm_source=test  '), profile);
assert.equal(profileLink('soundcloud.com/test-user/'), profile);
assert.equal(profileLink('https://on.soundcloud.com/T9J2?si=123'), 'https://on.soundcloud.com/T9J2');
for (const invalid of ['https://soundcloud.com.example.org/test', profile + '/one-track', 'https://example.org/']) {
  assert.throws(() => profileLink(invalid), { kind: 'parse' });
}

function track(provider: Track['provider'], id: string): Track {
  return { provider, id, artist: 'Artist', title: id, url: 'https://example.org/' + id };
}
const a = track('soundcloud', '1');
const b = track('soundcloud', '2');
const c = track('yandex', '1:10');
const d = track('yandex', '2:20');
assert.deepEqual(mergeLikes([], [a, b], [c, d]), [a, c, b, d]);
assert.deepEqual(mergeLikes([b], [a, b], [c, track('yandex', '1:11'), d]), [b, a, c, d]);
assert.deepEqual(mergeLikes([], [], [c, d]), [c, d]);
assert.deepEqual(mergeLikes([], [a, b], []), [a, b]);
assert.deepEqual(mergeLikes([], [], []), []);
assert.deepEqual(mergeLikes([], [{ ...a, blocked: true }], [c]), [c]);
console.log('Проверены публичные ссылки SoundCloud и общий список лайков');
