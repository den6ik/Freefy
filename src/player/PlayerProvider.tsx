import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import type { AudioPlayer } from 'expo-audio';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { providers } from '../providers/index.ts';
import type { Track } from '../providers/types.ts';
import { useLibrary } from '../state/library.tsx';
import { usePrefs } from '../state/prefs.tsx';

import { arrange, nextIndexFor, type RepeatMode } from './queue.ts';
type Slot = 0 | 1;

const SEEK_BACK_SEC = 3;

function lockScreen(player: AudioPlayer, track: Track) {
  try {
    player.setActiveForLockScreen(true, {
      title: track.title,
      artist: track.artist,
      artworkUrl: track.artwork,
    });
  } catch {
    // На вебе и в симуляторе lock screen недоступен — это не ошибка воспроизведения.
  }
}

function clearLockScreen(player: AudioPlayer) {
  try {
    player.clearLockScreenControls();
  } catch {
    // см. lockScreen
  }
}

function seekToStart(player: AudioPlayer) {
  try {
    player.seekTo(0);
  } catch {
    // Плеер без источника — просто нет seek.
  }
}

type PlayerContextValue = {
  queue: Track[];
  current: Track | null;
  currentIndex: number;
  playing: boolean;
  loading: boolean;
  error: string | null;
  positionSec: number;
  durationSec: number;
  repeat: RepeatMode;
  shuffle: boolean;
  playList: (tracks: Track[], startIndex?: number) => void;
  toggle: () => void;
  next: () => void;
  prev: () => void;
  seek: (seconds: number) => void;
  cycleRepeat: () => void;
  toggleShuffle: () => void;
  retry: () => void;
};

const PlayerContext = createContext<PlayerContextValue | null>(null);
// Спискам нужен выбор трека, обновления позиции 4 раза в секунду нужны только плееру.
type Selection = Pick<PlayerContextValue, 'current' | 'playList' | 'queue'>;
const SelectionContext = createContext<Selection | null>(null);

export function PlayerProvider({ children }: { children: ReactNode }) {
  const { prefs, update: updatePrefs } = usePrefs();
  const { record } = useLibrary();
  const playerA = useAudioPlayer(null, { updateInterval: 250 });
  const playerB = useAudioPlayer(null, { updateInterval: 250 });
  const statusA = useAudioPlayerStatus(playerA);
  const statusB = useAudioPlayerStatus(playerB);

  const slots = useMemo(() => [playerA, playerB] as const, [playerA, playerB]);
  const [queue, setQueue] = useState<Track[]>([]);
  const [index, setIndex] = useState(-1);
  const [activeSlot, setActiveSlot] = useState<Slot>(0);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [repeat, setRepeat] = useState<RepeatMode>('off');

  const queueRef = useRef<Track[]>([]);
  const originalRef = useRef<Track[]>([]);
  const indexRef = useRef(-1);
  const activeRef = useRef<Slot>(0);
  const repeatRef = useRef<RepeatMode>('off');
  const prefsRef = useRef(prefs);
  const recordRef = useRef(record);
  const loadTokenRef = useRef(0);
  const fadeTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const crossfadeActiveRef = useRef(false);
  const crossfadeTriedRef = useRef(false);
  const finishHandledRef = useRef(false);

  useEffect(() => {
    prefsRef.current = prefs;
  }, [prefs]);

  useEffect(() => {
    recordRef.current = record;
  }, [record]);

  useEffect(() => {
    setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: true,
      interruptionMode: 'doNotMix',
    }).catch(() => {
      // Без фонового режима приложение играет только на переднем плане.
    });
  }, []);

  const clearFade = useCallback(() => {
    if (fadeTimerRef.current) {
      clearInterval(fadeTimerRef.current);
      fadeTimerRef.current = null;
    }
  }, []);

  useEffect(() => () => {
    loadTokenRef.current++;
    clearFade();
  }, [clearFade]);

  const playAt = useCallback(
    async (target: number) => {
      const track = queueRef.current[target];
      if (!track || track.blocked) return;

      const token = ++loadTokenRef.current;
      crossfadeActiveRef.current = false;
      crossfadeTriedRef.current = false;
      clearFade();
      setError(null);
      setStarting(true);
      indexRef.current = target;
      setIndex(target);

      const slot = activeRef.current;
      const player = slots[slot];
      const other = slots[slot === 0 ? 1 : 0];

      try {
        player.pause();
        other.pause();
        clearLockScreen(other);
        clearLockScreen(player);
        // Ссылка на поток короткоживущая — резолвим в момент старта (AGENTS.md).
        const url = await providers[track.provider].streamUrl(track, prefsRef.current.quality);
        if (token !== loadTokenRef.current) return;
        player.replace({ uri: url });
        player.volume = 1;
        player.play();
        recordRef.current(track);
        lockScreen(player, track);
      } catch {
        if (token === loadTokenRef.current) setError('Не удалось воспроизвести');
      } finally {
        if (token === loadTokenRef.current) setStarting(false);
      }
    },
    [clearFade, slots],
  );

  const reorder = useCallback((tracks: Track[], current: Track, shuffle: boolean) => {
    const next = arrange(tracks, current, shuffle);
    if (next.index < 0) return -1;
    originalRef.current = tracks;
    queueRef.current = next.queue;
    setQueue(next.queue);
    indexRef.current = next.index;
    setIndex(next.index);
    return next.index;
  }, []);

  useEffect(() => {
    const track = queueRef.current[indexRef.current];
    if (track) reorder(originalRef.current, track, prefs.mode === 'shuffle');
  }, [prefs.mode, reorder]);

  const playList = useCallback(
    (tracks: Track[], startIndex = 0) => {
      const track = tracks[startIndex];
      if (!track || track.blocked) return;
      if (tracks === queueRef.current) void playAt(startIndex);
      else void playAt(reorder(tracks, track, prefsRef.current.mode === 'shuffle'));
    },
    [playAt, reorder],
  );

  const startCrossfade = useCallback(async () => {
    const token = loadTokenRef.current;
    const list = queueRef.current;
    const target = nextIndexFor(
      list.length,
      indexRef.current,
      repeatRef.current,
    );
    const track = list[target];
    if (target < 0 || target === indexRef.current || !track || track.blocked) {
      crossfadeActiveRef.current = false;
      return;
    }

    const fromSlot = activeRef.current;
    const toSlot: Slot = fromSlot === 0 ? 1 : 0;
    const outgoing = slots[fromSlot];
    const incoming = slots[toSlot];

    try {
      const url = await providers[track.provider].streamUrl(track, prefsRef.current.quality);
      if (token !== loadTokenRef.current || !outgoing.playing) return;
      if (list !== queueRef.current || !prefsRef.current.crossfadeSec || repeatRef.current === 'one') return;
      incoming.replace({ uri: url });
      incoming.volume = 0;
      incoming.play();

      activeRef.current = toSlot;
      setActiveSlot(toSlot);
      indexRef.current = target;
      setIndex(target);
      recordRef.current(track);
      clearLockScreen(outgoing);
      lockScreen(incoming, track);

      const durationMs = Math.max(500, prefsRef.current.crossfadeSec * 1000);
      const startedAt = Date.now();
      clearFade();
      fadeTimerRef.current = setInterval(() => {
        const progress = Math.min(1, (Date.now() - startedAt) / durationMs);
        outgoing.volume = 1 - progress;
        incoming.volume = progress;
        if (progress < 1) return;
        clearFade();
        try {
          outgoing.pause();
          outgoing.volume = 1;
          incoming.volume = 1;
        } catch {
          // Слот уже освобождён — нечего останавливать.
        }
        crossfadeActiveRef.current = false;
        crossfadeTriedRef.current = false;
      }, 50);
    } catch {
      // Не удалось подготовить следующий поток: дождёмся didJustFinish и переключимся жёстко.
    }
  }, [clearFade, slots]);

  const advanceAuto = useCallback(() => {
    if (repeatRef.current === 'one') {
      const player = slots[activeRef.current];
      seekToStart(player);
      player.play();
      return;
    }
    const target = nextIndexFor(
      queueRef.current.length,
      indexRef.current,
      repeatRef.current,
    );
    if (target >= 0) void playAt(target);
  }, [playAt, slots]);

  const activeStatus = activeSlot === 0 ? statusA : statusB;

  useEffect(() => {
    if (!activeStatus.didJustFinish) {
      finishHandledRef.current = false;
      return;
    }
    if (finishHandledRef.current || starting || error) return;
    finishHandledRef.current = true;
    advanceAuto();
  }, [activeStatus.didJustFinish, advanceAuto, starting, error]);

  // Кроссфейд: запускаем за N секунд до конца, когда есть следующий трек.
  useEffect(() => {
    const fade = prefs.crossfadeSec;
    if (starting || error || fade <= 0 || crossfadeActiveRef.current || crossfadeTriedRef.current) return;
    if (!activeStatus.isLoaded || !activeStatus.playing || activeStatus.duration <= 0) return;
    const remaining = activeStatus.duration - activeStatus.currentTime;
    if (remaining <= 0 || remaining > fade) return;
    if (repeat === 'one') return;
    crossfadeActiveRef.current = true;
    crossfadeTriedRef.current = true;
    void startCrossfade();
  }, [activeStatus, prefs.crossfadeSec, repeat, startCrossfade, starting, error]);

  const current = index >= 0 ? (queue[index] ?? null) : null;
  const failure = error ?? (!starting && activeStatus.error ? 'Не удалось воспроизвести' : null);
  const durationSec = !starting && !failure && activeStatus.duration > 0
    ? activeStatus.duration : (current?.durationMs ?? 0) / 1000;
  const loading =
    !failure && (starting || (current !== null && (!activeStatus.isLoaded || activeStatus.isBuffering)));

  const toggle = useCallback(() => {
    if (!current) {
      if (queueRef.current.length > 0) {
        void playAt(indexRef.current >= 0 ? indexRef.current : 0);
      }
      return;
    }
    const player = slots[activeRef.current];
    const other = slots[activeRef.current === 0 ? 1 : 0];
    if (activeStatus.playing) {
      loadTokenRef.current++;
      player.pause();
      other.pause();
      return;
    }
    if (activeStatus.didJustFinish || positionAtEnd(activeStatus.currentTime, durationSec)) {
      seekToStart(player);
    }
    player.play();
  }, [activeStatus, current, durationSec, playAt, slots]);

  const next = useCallback(() => {
    if (!current) {
      if (queueRef.current.length > 0) void playAt(0);
      return;
    }
    const length = queueRef.current.length;
    const target = (indexRef.current + 1) % length;
    void playAt(target);
  }, [current, playAt]);

  const prev = useCallback(() => {
    if (!current) return;
    if (activeStatus.currentTime > SEEK_BACK_SEC) {
      seekToStart(slots[activeRef.current]);
      return;
    }
    const length = queueRef.current.length;
    const target = (indexRef.current - 1 + length) % length;
    void playAt(target);
  }, [activeStatus.currentTime, current, playAt, slots]);

  const seek = useCallback(
    (seconds: number) => {
      const limit = durationSec > 0 ? durationSec : seconds;
      const safe = Math.min(Math.max(0, seconds), limit);
      slots[activeRef.current].seekTo(safe);
    },
    [durationSec, slots],
  );

  const cycleRepeat = useCallback(() => {
    setRepeat((currentRepeat) => {
      const nextRepeat: RepeatMode =
        currentRepeat === 'off' ? 'all' : currentRepeat === 'all' ? 'one' : 'off';
      repeatRef.current = nextRepeat;
      return nextRepeat;
    });
  }, []);

  const toggleShuffle = useCallback(() => {
    updatePrefs({ mode: prefsRef.current.mode === 'shuffle' ? 'sequential' : 'shuffle' });
  }, [updatePrefs]);

  const retry = useCallback(() => {
    if (indexRef.current >= 0) void playAt(indexRef.current);
  }, [playAt]);

  const value = useMemo(
    () => ({
      queue,
      current,
      currentIndex: index,
      playing: !starting && !failure && activeStatus.playing,
      loading,
      error: failure,
      positionSec: starting || failure ? 0 : activeStatus.currentTime,
      durationSec,
      repeat,
      shuffle: prefs.mode === 'shuffle',
      playList,
      toggle,
      next,
      prev,
      seek,
      cycleRepeat,
      toggleShuffle,
      retry,
    }),
    [
      queue,
      current,
      index,
      activeStatus.playing,
      activeStatus.currentTime,
      loading,
      failure,
      starting,
      durationSec,
      repeat,
      prefs.mode,
      playList,
      toggle,
      next,
      prev,
      seek,
      cycleRepeat,
      toggleShuffle,
      retry,
    ],
  );

  const selection = useMemo(() => ({ current, playList, queue }), [current, playList, queue]);
  return (
    <SelectionContext.Provider value={selection}>
      <PlayerContext.Provider value={value}>{children}</PlayerContext.Provider>
    </SelectionContext.Provider>
  );
}

export function useSelection(): Selection {
  const selection = useContext(SelectionContext);
  if (!selection) throw new Error('useSelection вне PlayerProvider');
  return selection;
}

export function usePlayer(): PlayerContextValue {
  const context = useContext(PlayerContext);
  if (!context) throw new Error('usePlayer вне PlayerProvider');
  return context;
}

function positionAtEnd(currentTime: number, duration: number): boolean {
  return duration > 0 && currentTime >= duration - 0.1;
}
