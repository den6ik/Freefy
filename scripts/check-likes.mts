import assert from 'node:assert/strict';
import { profileLink } from '../src/providers/soundcloud.ts';
import { mergeLikes, replaceLike } from '../src/state/likes.ts';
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
const imported = { ...a, yandexUrl: c.url };
const replacement = track('soundcloud', '3');
const first = replaceLike([b, a], [a, imported], {}, a, replacement)!;
assert.deepEqual(first.likes, [b, replacement]);
assert.deepEqual(mergeLikes(first.likes, [a], [imported], first.versions), [b, replacement]);
const restored = JSON.parse(JSON.stringify(first.versions));
const rematched = { ...imported, id: '90' };
assert.deepEqual(mergeLikes([], [], [rematched], restored).map(t => t.id), ['3']);
const again = replaceLike([], [rematched], restored, replacement, b)!;
assert.deepEqual(mergeLikes([], [], [rematched], again.versions).map(t => t.id), ['2']);
assert.equal(replaceLike([], [b], {}, a, replacement), undefined);
assert.deepEqual(replaceLike([a, b], [], {}, a, b)?.likes, [b]);
assert.deepEqual(mergeLikes([], [], [], restored), []);
console.log('Проверены публичные ссылки SoundCloud и общий список лайков');
