import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { isRunningInExpoGo } from 'expo';
import { Platform } from 'react-native';
import type { AudioPlayer } from 'expo-audio';
import { createContext, useCallback, useContext, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { resolvePlayback, streamUrl } from '../providers/index.ts';
import { ProviderError } from '../providers/types.ts';
import type { StreamQuality, Track } from '../providers/types.ts';
import { useLibrary } from '../state/library.tsx';
import { offersOriginal } from '../providers/soundcloud.ts';
import { usePrefs } from '../state/prefs.tsx';

import { arrange, nextIndexFor, overlapSeconds, retryDelay, type RepeatMode } from './queue.ts';
import { createSystemMedia, listenForTracks, type TrackCommand } from './systemMedia.ts';
import { useWave, type WaveAction } from './useWave.ts';
type Slot = 0 | 1;
type PlaybackOverride = { track: Track; quality: StreamQuality } & (
  { kind: 'retry' } | { kind: 'version'; url: string }
);

const SEEK_BACK_SEC = 3;
// Служба воспроизведения из app.json добавляется при нативной сборке. В Expo Go на Android её нет.
const android = Platform.OS === 'android';
const supportsLockScreen = !android || !isRunningInExpoGo();

type PlayerContextValue = {
  liked: boolean;
  saved: boolean;
  toggleLike: () => void;
  saveTrack: () => void;
  source: Track | null;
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
  switchVersion: (track: Track, signal: AbortSignal) => Promise<string | undefined>;
  wave: ReturnType<typeof useWave>;
};

const PlayerContext = createContext<PlayerContextValue | null>(null);
// Спискам нужен выбор трека, обновления позиции 4 раза в секунду нужны только плееру.
type Selection = Pick<PlayerContextValue, 'current' | 'source' | 'playList' | 'queue'>;
const SelectionContext = createContext<Selection | null>(null);

export function PlayerProvider({ children }: { children: ReactNode }) {
  const { prefs, update: updatePrefs } = usePrefs();
  const { record, ownLikes, toggleLike: changeLike, changeVersion, files, download, downloading } = useLibrary();
  const playerA = useAudioPlayer(null, { updateInterval: 250 });
  const playerB = useAudioPlayer(null, { updateInterval: 250 });
  const statusA = useAudioPlayerStatus(playerA);
  const statusB = useAudioPlayerStatus(playerB);

  const slots = useMemo(() => [playerA, playerB] as const, [playerA, playerB]);
  const [media] = useState(() => supportsLockScreen ? createSystemMedia(android) : null);
  const [queue, setQueue] = useState<Track[]>([]);
  const [index, setIndex] = useState(-1);
  const [activeSlot, setActiveSlot] = useState<Slot>(0);
  const [starting, setStarting] = useState(false);
  const [seekTarget, setSeekTarget] = useState<number>();
  const [source, setSource] = useState<Track | null>(null);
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
  const fallbackQuality = useRef<StreamQuality | null>(null);
  const fadeTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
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
    crossfadeTriedRef.current = false;
    if (fadeTimerRef.current) {
      clearInterval(fadeTimerRef.current);
      fadeTimerRef.current = null;
    }
  }, []);

  const cancelFade = useCallback(() => {
    // Отменяем и ещё не полученную ссылку, и уже запущенное перекрытие.
    loadTokenRef.current++;
    const fading = fadeTimerRef.current !== null;
    clearFade();
    if (!fading) return;
    const outgoing = slots[activeRef.current === 0 ? 1 : 0];
    outgoing.pause();
    outgoing.volume = 1;
    slots[activeRef.current].volume = 1;
  }, [clearFade, slots]);

  useEffect(() => () => {
    loadTokenRef.current++;
    clearFade();
    media?.clear();
  }, [clearFade, media]);

  const playAt = useCallback(
    async (target: number, override?: PlaybackOverride) => {
      const track = override?.track ?? queueRef.current[target];
      if (!track || track.blocked) return;

      const token = ++loadTokenRef.current;
      clearFade();
      setError(null);
      setStarting(true);
      setSeekTarget(undefined);
      setSource(null);
      indexRef.current = target;
      setIndex(target);

      const slot = activeRef.current;
      const player = slots[slot];
      const other = slots[slot === 0 ? 1 : 0];

      try {
        player.pause();
        other.pause();
        // Ссылка на поток короткоживущая — резолвим в момент старта (AGENTS.md).
        const quality = override?.quality ?? prefsRef.current.quality;
        const { found, url } = override?.kind === 'version'
          ? { found: track, url: override.url } : await resolvePlayback(track, quality);
        if (token !== loadTokenRef.current) return;
        fallbackQuality.current = override?.kind === 'retry' ? null : quality === 'high' ? 'economy' : 'high';
        player.replace({ uri: url });
        player.volume = 1;
        player.play();
        setSource(found);
        if (override?.kind !== 'retry' || track.id !== found.id) recordRef.current(found);
      } catch (reason) {
        if (token !== loadTokenRef.current) return;
        setError(reason instanceof ProviderError && reason.kind === 'unavailable'
          ? 'Нет доступной записи в SoundCloud' : 'Не удалось воспроизвести');
      } finally {
        if (token === loadTokenRef.current) setStarting(false);
      }
    },
    [clearFade, slots],
  );

  const commitWave = useCallback((tracks: Track[], action: WaveAction) => {
    const previous = action === 'start' ? [] : queueRef.current;
    const cursor = action === 'append' ? indexRef.current : previous.length;
    // Ограничиваем историю очереди и сохраняем текущий трек, даже если пользователь вернулся назад.
    const trim = Math.max(0, cursor - 60);
    const list = [...previous.slice(trim), ...tracks];
    originalRef.current = list;
    queueRef.current = list;
    setQueue(list);
    indexRef.current = cursor - trim;
    setIndex(cursor - trim);
    if (action !== 'append') void playAt(cursor - trim);
  }, [playAt]);

  const wave = useWave(queue, index, commitWave);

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
      else {
        wave.stop();
        void playAt(reorder(tracks, track, prefsRef.current.mode === 'shuffle'));
      }
    },
    [playAt, reorder, wave.stop],
  );

  const fadeVolumes = useCallback((outgoing: AudioPlayer, incoming: AudioPlayer, seconds: number) => {
    const startedAt = Date.now();
    fadeTimerRef.current = setInterval(() => {
      const progress = Math.min(1, (Date.now() - startedAt) / (seconds * 1000));
      outgoing.volume = 1 - progress;
      incoming.volume = progress;
      if (progress === 1) cancelFade();
    }, 50);
  }, [cancelFade]);

  const startCrossfade = useCallback(async () => {
    const token = loadTokenRef.current;
    const list = queueRef.current;
    const target = nextIndexFor(
      list.length,
      indexRef.current,
      repeatRef.current,
    );
    const track = list[target];
    if (target === indexRef.current || !track || track.blocked) return;

    const fromSlot = activeRef.current;
    const toSlot: Slot = fromSlot === 0 ? 1 : 0;
    const outgoing = slots[fromSlot];
    const incoming = slots[toSlot];

    try {
      const quality = prefsRef.current.quality;
      const { found, url } = await resolvePlayback(track, quality);
      if (token !== loadTokenRef.current || !outgoing.playing) return;
      if (list !== queueRef.current || repeatRef.current === 'one') return;
      const seconds = overlapSeconds(outgoing.duration, outgoing.currentTime, prefsRef.current.crossfadeSec);
      if (!seconds) return;
      incoming.replace({ uri: url });
      incoming.volume = 0;
      incoming.play();

      activeRef.current = toSlot;
      fallbackQuality.current = quality === 'high' ? 'economy' : 'high';
      setSeekTarget(undefined);
      setActiveSlot(toSlot);
      indexRef.current = target;
      setIndex(target);
      setSource(found);
      recordRef.current(found);

      fadeVolumes(outgoing, incoming, seconds);
    } catch {
      // Не удалось подготовить следующий поток: дождёмся didJustFinish и переключимся жёстко.
    }
  }, [fadeVolumes, slots]);

  const seek = useCallback(async (seconds: number) => {
    const player = slots[activeRef.current];
    if (!player.isLoaded) return;
    cancelFade();
    const token = loadTokenRef.current;
    try {
      const target = Math.min(Math.max(0, seconds), player.duration || seconds);
      setSeekTarget(target);
      await player.seekTo(target);
    } catch {
      if (token !== loadTokenRef.current) return;
      player.pause();
      setError('Не удалось перемотать трек');
      setSeekTarget(undefined);
    }
  }, [cancelFade, slots]);

  const advanceAuto = useCallback(() => {
    if (repeatRef.current === 'one') {
      const player = slots[activeRef.current];
      void seek(0);
      player.play();
      return;
    }
    if (wave.advance(false)) return;
    const target = nextIndexFor(
      queueRef.current.length,
      indexRef.current,
      repeatRef.current,
    );
    if (target >= 0) void playAt(target);
  }, [playAt, seek, slots, wave.advance]);

  const activeStatus = activeSlot === 0 ? statusA : statusB;
  // После отпускания ползунка Android ещё может присылать позицию до перемотки.
  useEffect(() => {
    if (seekTarget === undefined) return;
    const timeout = setTimeout(() => setSeekTarget(undefined), 3000);
    return () => clearTimeout(timeout);
  }, [seekTarget]);
  useEffect(() => {
    if (seekTarget !== undefined && Math.abs(activeStatus.currentTime - seekTarget) < 0.75) {
      setSeekTarget(undefined);
    }
  }, [activeStatus.currentTime, seekTarget]);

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
    if (starting || error || activeStatus.error || !fade || crossfadeTriedRef.current) return;
    if (!activeStatus.isLoaded || !activeStatus.playing || activeStatus.duration <= 0) return;
    if (!overlapSeconds(activeStatus.duration, activeStatus.currentTime, fade)) return;
    if (repeat === 'one') return;
    crossfadeTriedRef.current = true;
    void startCrossfade();
  }, [activeStatus, prefs.crossfadeSec, repeat, startCrossfade, starting, error]);

  const current = index >= 0 ? (queue[index] ?? null) : null;
  const delay = retryDelay(activeStatus);
  useEffect(() => {
    if (starting || error || delay === undefined || source?.provider !== 'soundcloud' || source.localUri) return;
    const token = loadTokenRef.current;
    const timer = setTimeout(() => {
      if (token !== loadTokenRef.current) return;
      const player = slots[activeSlot];
      if (retryDelay(player.currentStatus) === undefined) return;
      const quality = fallbackQuality.current;
      if (quality) void playAt(indexRef.current, { kind: 'retry', track: source, quality });
      else {
        player.pause();
        setError('Не удалось запустить поток SoundCloud');
      }
    }, delay);
    return () => clearTimeout(timer);
  }, [delay, error, source, starting, activeSlot, slots, playAt]);
  const failure = error ?? (!starting && activeStatus.error ? 'Не удалось воспроизвести' : null);
  const durationSec = !starting && !failure && activeStatus.duration > 0
    ? activeStatus.duration : (source?.durationMs ?? current?.durationMs ?? 0) / 1000;
  const loading =
    !failure && (starting || (current !== null && (!activeStatus.isLoaded || activeStatus.isBuffering)));

  useEffect(() => {
    if (failure) media?.clear();
  }, [failure, media]);

  // Системная пауза приходит прямо в ExoPlayer, минуя кнопку Freefy.
  useEffect(() => {
    if (!fadeTimerRef.current || activeStatus.playing || activeStatus.isBuffering) return;
    // Сразу после смены слота React ещё может хранить статус предыдущего потока.
    const player = slots[activeSlot];
    if (player.isLoaded && !player.playing) cancelFade();
  }, [activeSlot, activeStatus, cancelFade, slots]);

  const toggle = useCallback(() => {
    if (!current) {
      if (queueRef.current.length > 0) {
        void playAt(indexRef.current >= 0 ? indexRef.current : 0);
      }
      return;
    }
    const player = slots[activeRef.current];
    // Второе нажатие может опередить очередное обновление статуса (250 мс).
    if (player.playing || (activeStatus.isBuffering && activeStatus.playing)) {
      player.pause();
      cancelFade();
      return;
    }
    if (activeStatus.didJustFinish || positionAtEnd(activeStatus.currentTime, durationSec)) {
      void seek(0);
    }
    player.play();
  }, [activeStatus, cancelFade, current, durationSec, playAt, seek, slots]);

  const next = useCallback(() => {
    if (!current) {
      if (queueRef.current.length > 0) void playAt(0);
      return;
    }
    if (wave.advance(true)) return;
    const length = queueRef.current.length;
    const target = (indexRef.current + 1) % length;
    void playAt(target);
  }, [current, playAt, wave.advance]);

  const prev = useCallback(() => {
    if (!current) return;
    if (!failure && !loading && activeStatus.currentTime > SEEK_BACK_SEC) {
      void seek(0);
      return;
    }
    const length = queueRef.current.length;
    const target = (indexRef.current - 1 + length) % length;
    void playAt(target);
  }, [activeStatus.currentTime, current, failure, loading, playAt, seek]);

  const { liked, saved } = useMemo(() => {
    const same = (t: Track) => t.provider === source?.provider && t.id === source.id;
    return { liked: ownLikes.some(same), saved: !!source?.localUri || files.some(same) };
  }, [source, ownLikes, files]);
  const canDownload = !!source && !saved && !downloading && offersOriginal(source);
  const toggleLike = useCallback(() => {
    if (source) changeLike(source);
  }, [source, changeLike]);
  const saveTrack = useCallback(() => {
    if (source && canDownload) void download(source);
  }, [source, canDownload, download]);

  useEffect(() => {
    if (!media || !current || !source || failure || starting) return;
    const durationMs = durationSec > 0 ? Math.round(durationSec * 1000) : undefined;
    media.show(slots[activeSlot], source, android ? { liked, canDownload, durationMs } : undefined);
  }, [activeSlot, slots, current, source, failure, starting, media, liked, canDownload, durationSec]);

  const onTrackCommand = useEffectEvent((command: TrackCommand) => {
    if (command === 'next') next();
    if (command === 'previous') prev();
    if (command === 'like') toggleLike();
    if (command === 'download') saveTrack();
  });

  useEffect(() => {
    if (android && media) return listenForTracks(slots[activeSlot], onTrackCommand);
  }, [activeSlot, media, slots]);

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

  const switchVersion = useCallback(async (choice: Track, signal: AbortSignal) => {
    if (!source || !current || choice.blocked || choice.provider !== 'soundcloud') return;
    const token = loadTokenRef.current;
    const quality = prefsRef.current.quality;
    try {
      const url = await streamUrl(choice, quality);
      const cursor = indexRef.current;
      if (signal.aborted || token !== loadTokenRef.current || current !== queueRef.current[cursor]) return;
      const track = { ...choice, yandexUrl: source.yandexUrl, yandexQuery: source.yandexQuery };
      // Перемешивание восстанавливает очередь из исходного списка по ссылке на объект.
      const replace = (item: Track) => item === current ? track : item;
      originalRef.current = originalRef.current.map(replace);
      queueRef.current = queueRef.current.map(replace);
      setQueue(queueRef.current);
      changeVersion(current, track);
      await playAt(cursor, { kind: 'version', track, quality, url });
    } catch {
      if (token === loadTokenRef.current) return 'Эта версия недоступна. Выберите другую.';
    }
  }, [source, current, playAt, changeVersion]);

  const value = useMemo(
    () => ({
      queue,
      current,
      currentIndex: index,
      liked,
      saved,
      toggleLike,
      saveTrack,
      source,
      playing: !starting && !failure && activeStatus.playing,
      loading,
      error: failure,
      positionSec: starting || failure ? 0 : seekTarget ?? activeStatus.currentTime,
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
      switchVersion,
      wave,
    }),
    [
      queue,
      current,
      index,
      activeStatus.playing,
      activeStatus.currentTime,
      seekTarget,
      liked,
      saved,
      toggleLike,
      saveTrack,
      source,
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
      switchVersion,
      wave,
    ],
  );

  const selection = useMemo(() => ({ current, source, playList, queue }), [current, source, playList, queue]);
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
