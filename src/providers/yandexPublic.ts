import { ProviderError, type Track } from './types.ts';
import { toTrack, type YmTrack } from './yandex.ts';

export type YandexList = { title: string; tracks: Track[]; likes: boolean; skipped: number };
type Page = {
  title: string;
  visibility: string;
  available?: boolean;
  kind?: number;
  tracks: { track?: YmTrack }[];
  pager?: { total: number; perPage: number; page: number };
};

const origin = 'https://music.yandex.ru';
const invalid = 'Скопируйте ссылку на «Мне нравится» или плейлист из Яндекс Музыки.';

export function parseYandexLink(raw: string) {
  const match = raw.trim().match(/^(?:https?:\/\/)?music\.yandex\.(?:ru|com|by|kz|uz)\/([^?#\s]+?)(?:\/)?(?:[?#].*)?$/i);
  if (!match) throw new ProviderError(invalid, 'parse');
  const path = match[1];
  const uuid = path.match(/^playlists?\/((?:[a-z]{2}\.)?[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12})$/i);
  if (uuid) {
    const id = uuid[1].toLowerCase();
    return { url: origin + '/playlists/' + id, path: '/playlist/' + id, likes: id.startsWith('lk.') };
  }
  const legacy = path.match(/^(?:users\/([^/]+)\/playlists|iframe\/playlist\/([^/]+))\/(\d+)$/);
  if (!legacy) throw new ProviderError(invalid, 'parse');
  let owner: string;
  try { owner = decodeURIComponent(legacy[1] || legacy[2]); }
  catch { throw new ProviderError(invalid, 'parse'); }
  if (!/^[\w@.+-]+$/.test(owner) || /^\.+$/.test(owner)) throw new ProviderError(invalid, 'parse');
  const apiPath = '/users/' + encodeURIComponent(owner) + '/playlists/' + legacy[3];
  return { url: origin + apiPath, path: apiPath, likes: legacy[3] === '3' };
}

const pageSize = 200;

async function requestPage(url: string, signal?: AbortSignal) {
  // Публичный импорт не должен зависеть от аккаунта и его сессии.
  for (let attempt = 0; attempt < 2; attempt++) {
    if (signal?.aborted) throw new ProviderError('Импорт отменён.', 'network');
    try {
      return await fetch(url, { credentials: 'omit', signal, headers: { Accept: 'application/json' } });
    } catch {
      // Повторяем только при обрыве связи. Ответы сервера обрабатываем один раз.
    }
  }
  throw new ProviderError('Не удалось подключиться к Яндекс Музыке.', 'network');
}

async function getPage(path: string, page: number, signal?: AbortSignal): Promise<Page> {
  const query = '?page=' + page + '&page-size=' + pageSize;
  const response = await requestPage('https://api.music.yandex.ru' + path + query, signal);
  if ([401, 403, 404].includes(response.status)) {
    throw new ProviderError('Плейлист закрыт или не найден. Проверьте публичную ссылку.', 'unavailable');
  }
  if (!response.ok) throw new ProviderError('Яндекс Музыка недоступна (HTTP ' + response.status + ').', 'network');
  const data = await response.json().catch(() => null);
  const list: Page = data?.result;
  if (list && (list.visibility === 'private' || list.available === false)) {
    throw new ProviderError('Плейлист недоступен для публичного импорта.', 'unavailable');
  }
  if (!list || list.visibility !== 'public' || typeof list.title !== 'string' || !Array.isArray(list.tracks)) {
    throw new ProviderError('Не удалось прочитать плейлист Яндекс Музыки.', 'parse');
  }
  return list;
}

function readTrack(entry: Page['tracks'][number]) {
  const track = entry?.track;
  if (!track || typeof track.title !== 'string' || !track.title || !track.id ||
      !Array.isArray(track.artists) || track.artists.some(a => !a)) return;
  return { ...toTrack(track), blocked: track.available === false || undefined };
}

export async function loadYandexList(url: string, signal?: AbortSignal): Promise<YandexList> {
  const link = parseYandexLink(url);
  const first = await getPage(link.path, 0, signal);
  const { total, perPage } = first.pager ?? { total: first.tracks.length, perPage: pageSize };
  if (!Number.isSafeInteger(total) || total < 0 || (total && (!Number.isSafeInteger(perPage) || perPage <= 0))) {
    throw new ProviderError('Не удалось определить размер плейлиста.', 'parse');
  }
  const tracks: Track[] = [];
  const pages = total ? Math.ceil(total / perPage) : 1;
  for (let i = 0; i < pages; i++) {
    if (signal?.aborted) throw new ProviderError('Импорт отменён.', 'network');
    const page = i ? await getPage(link.path, i, signal) : first;
    if (i && page.pager?.page !== i) throw new ProviderError('Яндекс не вернул следующую страницу.', 'parse');
    for (const entry of page.tracks) {
      const track = readTrack(entry);
      if (track) tracks.push(track);
    }
  }
  if (total && !tracks.length) throw new ProviderError('В плейлисте нет доступных треков.', 'unavailable');
  return { title: first.title, likes: link.likes || first.kind === 3, tracks, skipped: Math.max(0, total - tracks.length) };
}
