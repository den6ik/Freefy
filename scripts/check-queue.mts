import assert from 'node:assert/strict';
import { arrange, nextIndexFor } from '../src/player/queue.ts';
import type { Track } from '../src/providers/types.ts';

const tracks: Track[] = ['a', 'b', 'c', 'd'].map(id => ({
  provider: 'local', id, title: id, artist: id, url: id, blocked: id === 'b',
}));
const original = arrange(tracks, tracks[2], false);
assert.deepEqual(original.queue.map(track => track.id), ['a', 'c', 'd']);
assert.equal(original.index, 1);
assert.equal(arrange(tracks, tracks[1], true).index, -1);
const shuffled = arrange(tracks, tracks[2], true);
assert.equal(shuffled.queue[0], tracks[2]);
assert.deepEqual(new Set(shuffled.queue), new Set(original.queue));
assert.equal(nextIndexFor(3, 0, 'off'), 1);
assert.equal(nextIndexFor(3, 2, 'off'), -1);
assert.equal(nextIndexFor(3, 2, 'all'), 0);
assert.equal(nextIndexFor(3, 2, 'one'), 2);
assert.equal(nextIndexFor(0, -1, 'all'), -1);
console.log('Очередь, перемешивание и повтор проверены');
