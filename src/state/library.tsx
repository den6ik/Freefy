import AsyncStorage from '@react-native-async-storage/async-storage';
import * as DocumentPicker from 'expo-document-picker';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { ProviderError, type Track } from '../providers/types.ts';
import { usePrefs } from './prefs.tsx';
import { useRemoteLikes } from './useRemoteLikes.ts';
import { mergeLikes, replaceLike, type Versions } from './likes.ts';
import { useYandexLinks } from './useYandexLinks.ts';
import { saveAudio } from './download.ts';

export type HistoryEntry = { track: Track; playedAt: number };

type StoredLibrary = { likes: Track[]; files: Track[]; history: HistoryEntry[]; versions: Versions };

export const EMPTY_LIBRARY: StoredLibrary = { likes: [], files: [], history: [], versions: {} };

const STORAGE_KEY = 'freefy.library.v1';
const MAX_HISTORY = 100;
const AUDIO_EXTENSIONS = ['mp3', 'aac', 'm4a'];

function parseLibrary(raw: string | null): StoredLibrary {
  if (raw === null) return EMPTY_LIBRARY;
  const value = JSON.parse(raw) as Partial<StoredLibrary>;
  if (!Array.isArray(value.likes) || !Array.isArray(value.files) || !Array.isArray(value.history)) {
    throw new Error('Не удалось прочитать библиотеку');
  }
  return { likes: value.likes, files: value.files, history: value.history, versions: value.versions ?? {} };
}

function baseName(name: string): string {
  return name.replace(/\.[^.]+$/, '');
}

type LibraryContextValue = {
  loaded: boolean;
  storageError: string | null;
  retryStorage: () => void;
  likes: Track[];
  ownLikes: Track[];
  toggleLike: (track: Track) => void;
  changeVersion: (from: Track, to: Track) => void;
  publicLikes: ReturnType<typeof useRemoteLikes>;
  linkedMusic: ReturnType<typeof useYandexLinks>;
  files: Track[];
  history: HistoryEntry[];
  filesError: string | null;
  filesMessage: string | null;
  importFiles: () => Promise<void>;
  download: (source: string | Track) => Promise<void>;
  downloading: boolean;
  record: (track: Track) => void;
};

const LibraryContext = createContext<LibraryContextValue | null>(null);

function useStoredLibrary() {
  const [library, setLibrary] = useState<StoredLibrary>(EMPTY_LIBRARY);
  const latest = useRef(EMPTY_LIBRARY);
  const [loaded, setLoaded] = useState(false);
  const [failure, setFailure] = useState<'read' | 'write' | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (!alive) return;
        latest.current = parseLibrary(raw);
        setLibrary(latest.current);
        setFailure(null);
      })
      .catch(() => {
        if (alive) setFailure('read');
      })
      .finally(() => {
        if (alive) setLoaded(true);
      });
    return () => {
      alive = false;
    };
  }, [attempt]);

  // Пока идёт импорт, плеер может записать новую историю.
  const persist = useCallback((patch: Partial<StoredLibrary>) => {
    // После ошибки чтения запись истории не должна затереть библиотеку на диске.
    if (!loaded || failure === 'read') return;
    const next = { ...latest.current, ...patch };
    latest.current = next;
    setLibrary(next);
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).then(
      () => { if (next === latest.current) setFailure(null); },
      () => { if (next === latest.current) setFailure('write'); },
    );
  }, [failure, loaded]);
  const retryStorage = useCallback(() => {
    if (failure === 'read') setAttempt(n => n + 1);
    if (failure === 'write') persist({});
  }, [failure, persist]);
  const storageError = failure === 'read' ? 'Не удалось прочитать библиотеку'
    : failure === 'write' ? 'Не удалось сохранить библиотеку' : null;
  return { loaded, library, storageError, retryStorage, persist, latest };
}

export function LibraryProvider({ children }: { children: ReactNode }) {
  const { loaded, library, storageError, retryStorage, persist, latest } = useStoredLibrary();
  const { prefs } = usePrefs();
  const publicLikes = useRemoteLikes(prefs.soundcloudProfile);
  const linkedMusic = useYandexLinks(library.versions, loaded);
  const toggleLike = useCallback((track: Track) => {
    const current = latest.current.likes;
    const rest = current.filter(t => t.provider !== track.provider || t.id !== track.id);
    persist({ likes: rest.length === current.length ? [track, ...current] : rest });
  }, [latest, persist]);
  const likes = useMemo(() => {
    const remote = publicLikes.connected ? publicLikes.tracks : [];
    return mergeLikes(library.likes, remote, linkedMusic.likes, library.versions);
  }, [library.likes, library.versions, publicLikes.connected, publicLikes.tracks, linkedMusic.likes]);
  const changeVersion = useCallback((from: Track, to: Track) => {
    const { likes, versions } = latest.current;
    const patch = replaceLike(likes, [...publicLikes.tracks, ...linkedMusic.likes], versions, from, to);
    if (patch) persist(patch);
  }, [latest, persist, publicLikes.tracks, linkedMusic.likes]);
  const [filesError, setFilesError] = useState<string | null>(null);
  const [filesMessage, setFilesMessage] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const busy = useRef(false);
  const download = useCallback(async (source: string | Track) => {
    if (busy.current || !loaded || storageError) return;
    busy.current = true;
    setDownloading(true);
    setFilesError(null);
    setFilesMessage(null);
    try {
      const saved = await saveAudio(source, latest.current.files);
      const rest = latest.current.files.filter(t => t.provider !== saved.provider || t.id !== saved.id);
      persist({ files: [saved, ...rest] });
      setFilesMessage('Сохранено в «Файлы» · ' + saved.title);
    } catch (reason) {
      if (reason instanceof ProviderError && reason.kind === 'auth') {
        setFilesError('SoundCloud требует вход. Скачайте оригинал на сайте с компьютера и добавьте его через «Файлы».');
        return;
      }
      setFilesError(typeof source === 'string'
        ? 'Не удалось скачать. Проверьте прямую ссылку на аудиофайл и свободное место.'
        : 'SoundCloud не отдал оригинал. Проверьте доступ к скачиванию на странице трека.');
    } finally {
      busy.current = false;
      setDownloading(false);
    }
  }, [loaded, storageError, persist, latest]);

  const importFiles = useCallback(async () => {
    setFilesError(null);
    setFilesMessage(null);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: 'audio/*',
        multiple: true,
        copyToCacheDirectory: false,
      });
      if (result.canceled) return;

      const picked: Track[] = [];
      for (const asset of result.assets) {
        const extension = asset.name.split('.').pop()?.toLowerCase() ?? '';
        if (!AUDIO_EXTENSIONS.includes(extension)) continue;
        const name = baseName(asset.name);
        picked.push({
          provider: 'local',
          id: asset.uri,
          title: name,
          artist: name,
          url: asset.uri,
          localUri: asset.uri,
          artwork: undefined,
        });
      }

      if (picked.length === 0) {
        setFilesError('Не удалось прочитать файл. Поддерживаются mp3 и aac.');
        return;
      }

      const known = new Set(latest.current.files.map((track) => track.id));
      const fresh = picked.filter((track) => !known.has(track.id));
      persist({ files: [...fresh, ...latest.current.files] });
      setFilesMessage(`Добавлено ${fresh.length} файлов`);
    } catch {
      setFilesError('Не удалось прочитать файл. Поддерживаются mp3 и aac.');
    }
  }, [persist]);

  const record = useCallback(
    (track: Track) => {
      const entry: HistoryEntry = { track, playedAt: Date.now() };
      const rest = latest.current.history.filter(
        (item) => !(item.track.provider === track.provider && item.track.id === track.id),
      );
      persist({ history: [entry, ...rest].slice(0, MAX_HISTORY) });
    },
    [persist],
  );

  const value = useMemo(
    () => ({
      loaded,
      storageError,
      retryStorage,
      likes,
      ownLikes: library.likes,
      changeVersion,
      toggleLike,
      publicLikes,
      linkedMusic,
      files: library.files,
      history: library.history,
      filesError,
      filesMessage,
      importFiles,
      downloading,
      download,
      record,
    }),
    [
      loaded,
      storageError,
      retryStorage,
      library,
      likes,
      changeVersion,
      toggleLike,
      publicLikes,
      linkedMusic,
      filesError,
      filesMessage,
      importFiles,
      downloading,
      download,
      record,
    ],
  );

  return <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>;
}

export function useLibrary(): LibraryContextValue {
  const context = useContext(LibraryContext);
  if (!context) throw new Error('useLibrary вне LibraryProvider');
  return context;
}
