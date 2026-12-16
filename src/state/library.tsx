import AsyncStorage from '@react-native-async-storage/async-storage';
import * as DocumentPicker from 'expo-document-picker';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { likes as fetchLikes } from '../providers/soundcloud.ts';
import type { Track } from '../providers/types.ts';

export type HistoryEntry = { track: Track; playedAt: number };

type StoredLibrary = { likes: Track[]; files: Track[]; history: HistoryEntry[] };

export const EMPTY_LIBRARY: StoredLibrary = { likes: [], files: [], history: [] };

const STORAGE_KEY = 'freefy.library.v1';
const MAX_HISTORY = 100;
const AUDIO_EXTENSIONS = ['mp3', 'aac', 'm4a'];

function parseLibrary(raw: string | null): StoredLibrary {
  if (!raw) return EMPTY_LIBRARY;
  try {
    const value = JSON.parse(raw) as Partial<StoredLibrary>;
    return {
      likes: Array.isArray(value.likes) ? value.likes : [],
      files: Array.isArray(value.files) ? value.files : [],
      history: Array.isArray(value.history) ? value.history : [],
    };
  } catch {
    return EMPTY_LIBRARY;
  }
}

function baseName(name: string): string {
  return name.replace(/\.[^.]+$/, '');
}

type LibraryContextValue = {
  loaded: boolean;
  likes: Track[];
  files: Track[];
  history: HistoryEntry[];
  importingLikes: boolean;
  likesError: string | null;
  likesMessage: string | null;
  filesError: string | null;
  filesMessage: string | null;
  importLikes: (token: string) => Promise<void>;
  importFiles: () => Promise<void>;
  record: (track: Track) => void;
};

const LibraryContext = createContext<LibraryContextValue | null>(null);

export function LibraryProvider({ children }: { children: ReactNode }) {
  const [library, setLibrary] = useState<StoredLibrary>(EMPTY_LIBRARY);
  const latest = useRef(EMPTY_LIBRARY);
  const [loaded, setLoaded] = useState(false);
  const [importingLikes, setImportingLikes] = useState(false);
  const [likesError, setLikesError] = useState<string | null>(null);
  const [likesMessage, setLikesMessage] = useState<string | null>(null);
  const [filesError, setFilesError] = useState<string | null>(null);
  const [filesMessage, setFilesMessage] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (!alive) return;
        latest.current = parseLibrary(raw);
        setLibrary(latest.current);
      })
      .catch(() => {
        // Библиотека — не критичный путь: пустое состояние честнее падения.
      })
      .finally(() => {
        if (alive) setLoaded(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  // Пока идёт импорт, плеер может записать новую историю.
  const persist = useCallback((patch: Partial<StoredLibrary>) => {
    const next = { ...latest.current, ...patch };
    latest.current = next;
    setLibrary(next);
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => {
      // Пишем молча: UI уже показывает применённое состояние.
    });
  }, []);

  const importLikes = useCallback(
    async (token: string) => {
      setImportingLikes(true);
      setLikesError(null);
      setLikesMessage(null);
      try {
        const tracks = await fetchLikes(200);
        if (tracks.length === 0) {
          setLikesMessage('Лайков пока нет');
          persist({ likes: [] });
          return;
        }
        persist({ likes: tracks });
        setLikesMessage(`Импортировано ${tracks.length} треков`);
      } catch {
        setLikesError(
          token
            ? 'Не удалось импортировать лайки. Проверьте токен.'
            : 'Лайки не импортированы. Добавьте токен SoundCloud.',
        );
      } finally {
        setImportingLikes(false);
      }
    },
    [persist],
  );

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
      likes: library.likes,
      files: library.files,
      history: library.history,
      importingLikes,
      likesError,
      likesMessage,
      filesError,
      filesMessage,
      importLikes,
      importFiles,
      record,
    }),
    [
      loaded,
      library,
      importingLikes,
      likesError,
      likesMessage,
      filesError,
      filesMessage,
      importLikes,
      importFiles,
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
