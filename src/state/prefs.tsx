import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { StreamQuality } from '../providers/types.ts';

export type PlayMode = 'sequential' | 'shuffle';

export type Prefs = {
  quality: StreamQuality;
  mode: PlayMode;
  crossfadeSec: number;
  yandexLinks: string[];
  soundcloudProfile: string;
  soundcloudHintSeen: boolean;
  waveFavorites: string[];
  waveExcluded: string[];
};

export const DEFAULT_PREFS: Prefs = {
  quality: 'high',
  mode: 'sequential',
  crossfadeSec: 0,
  yandexLinks: [],
  soundcloudProfile: '',
  soundcloudHintSeen: false,
  waveFavorites: [],
  waveExcluded: [],
};

const STORAGE_KEY = 'freefy.prefs.v1';

function trackKeys(value: unknown): string[] {
  return Array.isArray(value) ? value.filter(key => typeof key === 'string').slice(0, 100) : [];
}

/** Терпимый разбор: битое хранилище не должно ронять приложение. */
function parsePrefs(raw: string | null): Prefs {
  if (!raw) return DEFAULT_PREFS;
  try {
    const value = JSON.parse(raw) as Partial<Prefs>;
    const crossfade = Number(value.crossfadeSec);
    return {
      quality: value.quality === 'economy' ? 'economy' : 'high',
      mode: value.mode === 'shuffle' ? 'shuffle' : 'sequential',
      crossfadeSec: Number.isFinite(crossfade) ? Math.min(12, Math.max(0, Math.round(crossfade))) : 0,
      yandexLinks: Array.isArray(value.yandexLinks)
        ? [...new Set(value.yandexLinks.filter(item => typeof item === 'string'))] : [],
      soundcloudProfile: typeof value.soundcloudProfile === 'string' ? value.soundcloudProfile : '',
      soundcloudHintSeen: value.soundcloudHintSeen === true,
      waveFavorites: trackKeys(value.waveFavorites),
      waveExcluded: trackKeys(value.waveExcluded),
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

type PrefsContextValue = {
  prefs: Prefs;
  loaded: boolean;
  error: string | null;
  update: (patch: Partial<Prefs>) => void;
  reload: () => void;
};

const PrefsContext = createContext<PrefsContextValue | null>(null);

export function PrefsProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState<Prefs>(DEFAULT_PREFS);
  const latest = useRef(DEFAULT_PREFS);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    setError(null);
    setLoaded(false);
    // Удаляем данные старого входа без чтения токена. Ссылки хранятся отдельно в настройках.
    AsyncStorage.removeItem('freefy.yandexToken').catch(() => {
      if (alive) setError('Не удалось удалить старые данные входа');
    });
    AsyncStorage.getItem(STORAGE_KEY)
      .then(raw => {
        if (!alive) return;
        const next = parsePrefs(raw);
        if (raw?.includes('"soundcloudToken"') || raw?.includes('"yandexClientId"')) {
          AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => {
            if (alive) setError('Не удалось обновить настройки');
          });
        }
        latest.current = next;
        setPrefs(next);
      })
      .catch(() => {
        if (!alive) return;
        setError('Не удалось загрузить настройки');
      })
      .finally(() => {
        if (alive) setLoaded(true);
      });
    return () => {
      alive = false;
    };
  }, [attempt]);

  const update = useCallback((patch: Partial<Prefs>) => {
    setError(null);
    const next = { ...latest.current, ...patch };
    latest.current = next;
    setPrefs(next);
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => {
      if (latest.current === next) setError('Не удалось сохранить настройки');
    });
  }, []);

  const reload = useCallback(() => setAttempt((value) => value + 1), []);

  const value = useMemo(
    () => ({ prefs, loaded, error, update, reload }),
    [prefs, loaded, error, update, reload],
  );

  return <PrefsContext.Provider value={value}>{children}</PrefsContext.Provider>;
}

export function usePrefs(): PrefsContextValue {
  const context = useContext(PrefsContext);
  if (!context) throw new Error('usePrefs вне PrefsProvider');
  return context;
}
