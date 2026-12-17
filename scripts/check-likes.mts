import assert from 'node:assert/strict';
import { profileLink } from '../src/providers/soundcloud.ts';

const profile = 'https://soundcloud.com/test-user';
assert.equal(profileLink('  https://m.soundcloud.com/test-user/likes?utm_source=test  '), profile);
assert.equal(profileLink('soundcloud.com/test-user/'), profile);
assert.equal(profileLink('https://on.soundcloud.com/T9J2?si=123'), 'https://on.soundcloud.com/T9J2');
for (const invalid of ['https://soundcloud.com.example.org/test', profile + '/one-track', 'https://example.org/']) {
  assert.throws(() => profileLink(invalid), { kind: 'parse' });
}

console.log('Проверены публичные ссылки SoundCloud');
