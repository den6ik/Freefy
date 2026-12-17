import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import { publicLikes } from '../providers/soundcloud.ts';
import { ProviderError, type Track } from '../providers/types.ts';

type Result = { tracks: Track[]; loading: boolean; error?: string };
const idle: Result = { tracks: [], loading: false };

function errorText(reason: unknown) {
  return reason instanceof ProviderError && ['unavailable', 'parse'].includes(reason.kind)
    ? 'Проверьте ссылку на публичный профиль SoundCloud.'
    : 'Не удалось обновить публичные лайки SoundCloud.';
}

export function useRemoteLikes(account: string) {
  const marker = useMemo(() => ({}), [account]);
  const [result, setResult] = useState<Result & { marker?: object }>(idle);
  const [attempt, setAttempt] = useState(0);
  const refresh = useCallback(() => setAttempt(n => n + 1), []);

  useEffect(() => {
    if (!account) {
      setResult(idle);
      return;
    }
    const controller = new AbortController();
    const { signal } = controller;
    setResult(old => ({ marker, loading: true, tracks: old.marker === marker ? old.tracks : [] }));
    const request = publicLikes(account, signal);
    request.then(tracks => {
      if (!signal.aborted) setResult({ marker, tracks, loading: false });
    }).catch(reason => {
      if (!signal.aborted) setResult(old => ({ ...old, loading: false, error: errorText(reason) }));
    });
    const started = Date.now();
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active' && Date.now() - started > 5 * 60_000) refresh();
    });
    return () => {
      controller.abort();
      subscription.remove();
    };
  }, [account, marker, attempt, refresh]);

  const current = result.marker === marker ? result : idle;
  return { ...current, refresh, connected: !!account };
}
