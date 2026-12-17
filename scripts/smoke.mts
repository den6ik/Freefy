/**
 * Проверка провайдеров на живых API. Запуск: npm run smoke
 * Для публичной подборки Яндекса задайте YANDEX_PUBLIC_PLAYLIST.
 * Это не unit-тест, а быстрый контрактный прогон: он ловит смену схемы API.
 */
import {
  charts,
  publicLikes,
  relatedTracks,
  soundcloud,
} from '../src/providers/soundcloud.ts';
import { suggestions, waveKey } from '../src/player/wave.ts';
import { loadYandexList } from '../src/providers/yandexPublic.ts';

let failures = 0;

function check(condition: unknown, message: string) {
  if (condition) {
    console.log(`ok   ${message}`);
  } else {
    failures += 1;
    console.error(`FAIL ${message}`);
  }
}

if (process.env.YANDEX_PUBLIC_PLAYLIST) {
  const list = await loadYandexList(process.env.YANDEX_PUBLIC_PLAYLIST);
  check(list.tracks.length > 0 && list.tracks.every(t => t.title && t.artist && t.url.startsWith('https://music.yandex.ru/')),
    'Яндекс Музыка: публичный список по ссылке без токена');
}

const sc = await soundcloud.search('lofi', 3);
const first = await suggestions({ likes: [], history: [], favorites: [], excluded: [] });
check(first.length > 0 && first.length <= 8 && first.every(t => !t.blocked && t.url),
  'главная: есть доступные предложения без истории и логина');
const excluded = first.map(waveKey);
const next = await suggestions({ likes: sc, history: [], favorites: [], excluded });
const known = new Set([...excluded, ...sc.map(waveKey)]);
check(next.length > 0 && new Set(next.map(waveKey)).size === next.length &&
  next.every(t => !t.blocked && !known.has(waveKey(t))), 'главная: нет повторов, лайков и исключённых треков');
check(sc.length > 0, `soundcloud: поиск вернул ${sc.length} треков`);
check(sc.every((t) => t.title && t.artist && t.url), 'soundcloud: у каждого трека есть title/artist/url');

const playable = sc.find(track => !track.blocked);
check(!!playable, 'soundcloud: найден доступный трек');
if (playable) {
  const high = await soundcloud.streamUrl(playable, 'high');
  check(high.startsWith('https://'), 'soundcloud: ссылка на поток получена');
  check(high.includes('.m3u8'), 'soundcloud: поток — HLS (.m3u8), прогрессивных больше нет');

  const economy = await soundcloud.streamUrl(playable, 'economy');
  check(economy.startsWith('https://'), 'soundcloud: поток в эконом-качестве получен');
  const related = await relatedTracks(playable);
  check(related.some(t => !t.blocked), 'soundcloud: есть похожие треки для волны');
}

const trending = await charts('soundcloud:genres:all-music', 'trending music', 3);
check(trending.length > 0, `soundcloud: чарты all-music вернули ${trending.length} треков`);

const genre = await charts('soundcloud:genres:electronic', 'electronic music', 3);
check(genre.length > 0, `soundcloud: жанровый экран (fallback-поиск) вернул ${genre.length} треков`);

const publicTracks = await publicLikes('https://soundcloud.com/soundcloud/likes', undefined, 3);
check(publicTracks.length > 0 && publicTracks.every(t => t.title && t.url && t.provider === 'soundcloud'),
  'soundcloud: публичные лайки по ссылке без токена');


console.log(failures ? `\n${failures} проверок упало` : '\nвсе проверки прошли');
process.exit(failures ? 1 : 0);
