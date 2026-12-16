import { useCallback, useEffect, useState } from 'react';
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { providers } from '../providers/index.ts';
import type { Track } from '../providers/types.ts';

/**
 * Один трек за раз: очередь появится, когда появится экран плейлиста.
 * Состояние воспроизведения берём из плеера, а не дублируем в React-state.
 */
export function usePlayer() {
  const player = useAudioPlayer();
  const status = useAudioPlayerStatus(player);
  const [current, setCurrent] = useState<Track | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: true,
      interruptionMode: 'doNotMix',
    }).catch((e: Error) => setError(e.message));
  }, []);

  const play = useCallback(
    async (track: Track) => {
      setError(null);
      try {
        const url = await providers[track.provider].streamUrl(track);
        player.replace({ uri: url });
        player.play();
        setCurrent(track);
        // Без этого Android убивает звук через ~3 минуты в фоне.
        player.setActiveForLockScreen(true, {
          title: track.title,
          artist: track.artist,
          artworkUrl: track.artwork,
        });
      } catch (e) {
        setError((e as Error).message);
      }
    },
    [player],
  );

  const toggle = useCallback(() => {
    if (status.playing) {
      player.pause();
    } else {
      player.play();
    }
  }, [player, status.playing]);

  return { current, playing: status.playing, error, play, toggle };
}
