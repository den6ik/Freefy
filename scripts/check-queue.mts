import assert from 'node:assert/strict';
import { arrange, nextIndexFor, overlapSeconds, retryDelay } from '../src/player/queue.ts';
import type { Track } from '../src/providers/types.ts';

const tracks: Track[] = ['a', 'b', 'c', 'd'].map(id => ({
  provider: 'local', id, title: id, artist: id, url: id, blocked: id === 'b',
}));
const original = arrange(tracks, tracks[2], false);
const stalled = { isBuffering: true, playing: true, currentTime: 0 };
assert.equal(retryDelay(stalled), 15000);
assert.equal(retryDelay({ ...stalled, error: 'decoder' }), 0);
assert.equal(retryDelay({ ...stalled, playing: false }), undefined);
assert.equal(retryDelay({ ...stalled, currentTime: 18 }), undefined);
assert.equal(retryDelay({ ...stalled, isBuffering: false }), undefined);
const external: Track = { ...tracks[0], provider: 'yandex' };
assert.deepEqual(arrange([external, ...tracks], external, false).queue, [external, ...original.queue]);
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
assert.equal(overlapSeconds(60, 55, 5), 5);
assert.equal(overlapSeconds(60, 57.5, 5), 2.5);
assert.equal(overlapSeconds(60, 12, 5), 0);
assert.equal(overlapSeconds(60, 60, 5), 0);
assert.equal(overlapSeconds(60, 59, 0), 0);
console.log('Очередь, перемешивание, повтор и длительность кроссфейда проверены');
