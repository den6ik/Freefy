import assert from 'node:assert/strict';
import { freshTracks } from '../src/player/wave.ts';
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

console.log('Проверены свайпы и фильтрация волны');
