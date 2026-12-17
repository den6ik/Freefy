import { useCallback, useEffect, useRef, useState } from 'react';
import { ProviderError, type Track } from '../providers/types.ts';
import { useLibrary } from '../state/library.tsx';
import { usePrefs } from '../state/prefs.tsx';
import { waveBatch, waveKey } from './wave.ts';

type Session = {
  skipped: Set<string>;
  pending: boolean;
  advance: boolean;
};

export type WaveAction = 'start' | 'append' | 'advance';
type Commit = (tracks: Track[], action: WaveAction) => void;

function message(error: unknown) {
  if (error instanceof ProviderError && error.kind === 'unavailable') return error.message;
  return 'Не удалось загрузить волну. Проверьте подключение.';
}

export function useWave(queue: Track[], index: number, commit: Commit) {
  const { prefs, update } = usePrefs();
  const { history, likes } = useLibrary();
  const session = useRef<Session | null>(null);
  const [active, setActive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const current = queue[index];
  const favorite = !!current && prefs.waveFavorites.includes(waveKey(current));

  const stop = useCallback(() => {
    session.current = null;
    setActive(false);
    setBusy(false);
    setError(null);
  }, []);

  useEffect(() => () => { session.current = null; }, []);

  async function load(target: Session, first: boolean) {
    if (target.pending) return;
    target.pending = true;
    setBusy(true);
    setError(null);
    const recent = history.map(entry => entry.track);
    const favorites = recent.filter(track => prefs.waveFavorites.includes(waveKey(track)));
    try {
      const tracks = await waveBatch({
        previous: first ? queue.slice(-12) : queue, history: recent,
        favorites, likes, excluded: prefs.waveExcluded, skipped: target.skipped,
      });
      // Ручной выбор трека или запуск другой волны отменяет старую подгрузку.
      if (session.current !== target) return;
      setActive(true);
      commit(tracks, first ? 'start' : target.advance ? 'advance' : 'append');
    } catch (reason) {
      if (session.current !== target) return;
      if (first) session.current = null;
      setError(message(reason));
    } finally {
      if (session.current === target || !session.current) setBusy(false);
      target.pending = false;
      target.advance = false;
    }
  }

  function start() {
    const target: Session = { skipped: new Set(), pending: false, advance: false };
    session.current = target;
    setActive(false);
    void load(target, true);
  }

  useEffect(() => {
    const target = session.current;
    if (target && active && !busy && !error && queue.length - index <= 3) void load(target, false);
  }, [active, busy, error, queue, index]);

  function advance(manual: boolean) {
    const target = session.current;
    if (!active || !target || !current) return false;
    if (manual) {
      target.skipped.add(waveKey(current));
      if (target.skipped.size > 100) target.skipped.delete(target.skipped.values().next().value!);
    }
    if (index + 1 < queue.length) return false;
    target.advance = true;
    void load(target, false);
    return true;
  }

  function rate(like: boolean) {
    if (!current) return;
    const key = waveKey(current);
    const rest = prefs.waveFavorites.filter(id => id !== key);
    update({
      waveFavorites: like && !favorite ? [key, ...rest].slice(0, 100) : rest,
      waveExcluded: like ? prefs.waveExcluded : [key, ...prefs.waveExcluded].slice(0, 100),
    });
  }

  return { active, busy, error, start, stop, advance, rate, favorite };
}
