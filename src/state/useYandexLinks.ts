import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { loadYandexList, parseYandexLink, type YandexList } from '../providers/yandexPublic.ts';
import { ProviderError } from '../providers/types.ts';
import { usePrefs } from './prefs.tsx';
import { matchYandexList } from './yandexImport.ts';
import type { Versions } from './likes.ts';

export type LinkedList = {
  url: string;
  likes: boolean;
  loading: boolean;
  list?: YandexList;
  error?: string;
};

function useDownloads(versions: Versions) {
  const running = useRef(new Map<string, AbortController>());
  const matched = useRef(new Map<string, YandexList>());
  const [results, setResults] = useState<Partial<Record<string, LinkedList>>>({});

  const refresh = useCallback(async (url: string) => {
    if (running.current.has(url)) return;
    const controller = new AbortController();
    running.current.set(url, controller);
    const { signal } = controller;
    try {
      const { likes } = parseYandexLink(url);
      setResults(old => ({ ...old, [url]: { url, likes, ...old[url], error: undefined, loading: true } }));
      const original = await loadYandexList(url, signal);
      function publish(list: YandexList, loading = true) {
        if (signal.aborted) return;
        matched.current.set(url, list);
        setResults(old => ({ ...old, [url]: { url, list, likes: list.likes, loading } }));
      }
      const previous = matched.current.get(url)?.tracks ?? [];
      const list = await matchYandexList(original, signal, previous, publish, versions);
      publish(list, false);
    } catch (reason) {
      const error = reason instanceof ProviderError ? reason.message : 'Не удалось обновить плейлист.';
      const inaccessible = reason instanceof ProviderError && reason.kind === 'unavailable';
      if (!signal.aborted && inaccessible) matched.current.delete(url);
      if (!signal.aborted) setResults(old => ({
        ...old, [url]: { url, likes: old[url]?.likes ?? false,
          list: inaccessible ? undefined : old[url]?.list, error, loading: false },
      }));
    } finally {
      if (running.current.get(url) === controller) running.current.delete(url);
    }
  }, [versions]);

  function forget(url: string) {
    matched.current.delete(url);
    running.current.get(url)?.abort();
    running.current.delete(url);
    setResults(old => {
      const { [url]: removed, ...rest } = old;
      return rest;
    });
  }

  useEffect(() => () => {
    for (const controller of running.current.values()) controller.abort();
    running.current.clear();
  }, []);
  return { results, refresh, forget };
}

export function useYandexLinks(versions: Versions, loaded: boolean) {
  const { prefs: { yandexLinks: links }, update } = usePrefs();
  const { results, refresh, forget } = useDownloads(versions);

  useEffect(() => {
    if (loaded) for (const url of links) if (!results[url]) void refresh(url);
  }, [links, refresh, results, loaded]);

  useEffect(() => {
    if (!links.length) return;
    let last = Date.now();
    const sub = AppState.addEventListener('change', state => {
      if (state !== 'active' || Date.now() - last < 300000) return;
      last = Date.now();
      for (const url of links) void refresh(url);
    });
    return () => sub.remove();
  }, [links, refresh]);

  function add(raw: string) {
    const { url } = parseYandexLink(raw);
    if (links.includes(url)) throw new ProviderError('Этот список уже добавлен.', 'unavailable');
    update({ yandexLinks: [...links, url] });
  }

  function remove(url: string) {
    forget(url);
    update({ yandexLinks: links.filter(link => link !== url) });
  }

  const lists = useMemo(() => links.map(url => results[url]).filter(item => !!item), [links, results]);
  const likes = useMemo(() => lists.flatMap(item => item.likes && item.list ? item.list.tracks : []), [lists]);
  return { lists, likes, add, remove, refresh };
}
