import assert from 'node:assert/strict';
import type { AudioPlayer } from 'expo-audio';
import { createSystemMedia, listenForTracks, type TrackCommand } from '../src/player/systemMedia.ts';
import type { Track } from '../src/providers/types.ts';

const calls: unknown[] = [];
let dispatch: ((command: TrackCommand) => void) | undefined;
function player(id: string) {
  return {
    setActiveForLockScreen: (...args: unknown[]) => calls.push([id, 'start', ...args]),
    updateLockScreenMetadata: (data: unknown) => calls.push([id, 'update', data]),
    clearLockScreenControls: () => calls.push([id, 'clear']),
    addListener(event: string, handler: typeof dispatch) {
      assert.equal(event, 'freefyTrack');
      dispatch = handler;
      return { remove() { dispatch = undefined; } };
    },
  } as unknown as AudioPlayer;
}

const a = player('A');
const b = player('B');
const track: Track = {
  id: '1', provider: 'soundcloud', title: 'A', artist: 'Artist', artwork: 'https://example.org/a.jpg',
  url: 'https://example.org/1',
};
const media = createSystemMedia(true);
const stop = listenForTracks(a, command => calls.push(command));
media.show(a, track);
dispatch?.('next');
media.show(a, { ...track, title: 'B', artwork: undefined });
dispatch?.('previous');
dispatch?.('like');
dispatch?.('download');
stop();
assert.equal(dispatch, undefined);
media.show(b, track);
media.clear();
media.clear();
const meta = { title: 'A', artist: 'Artist', artworkUrl: track.artwork };
const buttons = { showNextTrack: true, showPreviousTrack: true, isLiveStream: false };
assert.deepEqual(calls, [
  ['A', 'start', true, meta, buttons],
  'next',
  ['A', 'update', { ...meta, title: 'B', artworkUrl: undefined }],
  'previous',
  'like',
  'download',
  ['A', 'clear'],
  ['B', 'start', true, meta, buttons],
  ['B', 'clear'],
]);
media.show(a, track, { liked: true, canDownload: false });
assert.deepEqual(calls.at(-1), ['A', 'start', true, { ...meta, liked: true, canDownload: false }, buttons]);
media.show(a, track, { liked: true, canDownload: false, durationMs: 180000 });
assert.deepEqual(calls.at(-1), ['A', 'update', { ...meta, liked: true, canDownload: false, durationMs: 180000 }]);
console.log('Медиасессия Android, команды, обновление обложки и смена плеера проверены');
