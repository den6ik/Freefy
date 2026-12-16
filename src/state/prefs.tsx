import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { StreamQuality } from '../providers/types.ts';
import { configureSoundcloud } from '../providers/index.ts';
import { loadYandexToken, saveYandexToken } from '../settings.ts';

export type PlayMode = 'sequential' | 'shuffle';

export type Prefs = {
  quality: StreamQuality;
  mode: PlayMode;
  crossfadeSec: number;
  soundcloudToken: string;
};

export const DEFAULT_PREFS: Prefs = {
  quality: 'high',
  mode: 'sequential',
  crossfadeSec: 0,
  soundcloudToken: '',
};

const STORAGE_KEY = 'freefy.prefs.v1';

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
      soundcloudToken: typeof value.soundcloudToken === 'string' ? value.soundcloudToken.trim() : '',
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
  yandexToken: string;
  saveYandex: (value: string) => Promise<void>;
};

const PrefsContext = createContext<PrefsContextValue | null>(null);

export function PrefsProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState<Prefs>(DEFAULT_PREFS);
  const latest = useRef(DEFAULT_PREFS);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [yandexToken, setYandexToken] = useState('');

  useEffect(() => {
    let alive = true;
    setError(null);
    setLoaded(false);
    Promise.all([AsyncStorage.getItem(STORAGE_KEY), loadYandexToken()])
      .then(([raw, token]) => {
        if (!alive) return;
        const next = parsePrefs(raw);
        configureSoundcloud({ oauthToken: next.soundcloudToken });
        latest.current = next;
        setPrefs(next);
        setYandexToken(token ?? '');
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
    if (patch.soundcloudToken !== undefined) configureSoundcloud({ oauthToken: patch.soundcloudToken });
    setError(null);
    const next = { ...latest.current, ...patch };
    latest.current = next;
    setPrefs(next);
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => {
      if (latest.current === next) setError('Не удалось сохранить настройки');
    });
  }, []);

  const reload = useCallback(() => setAttempt((value) => value + 1), []);
  const saveYandex = useCallback(async (value: string) => {
    await saveYandexToken(value);
    setYandexToken(value.trim());
  }, []);

  const value = useMemo(
    () => ({ prefs, loaded, error, update, reload, yandexToken, saveYandex }),
    [prefs, loaded, error, update, reload, yandexToken, saveYandex],
  );

  return <PrefsContext.Provider value={value}>{children}</PrefsContext.Provider>;
}

export function usePrefs(): PrefsContextValue {
  const context = useContext(PrefsContext);
  if (!context) throw new Error('usePrefs вне PrefsProvider');
  return context;
}
