/**
 * Проверка провайдеров на живых API. Запуск: npm run smoke
 * Для Яндекса нужен токен: $env:YANDEX_TOKEN="..."; npm run smoke
 * Это не unit-тест, а быстрый контрактный прогон: он ловит смену схемы API.
 */
import { soundcloud } from '../src/providers/soundcloud.ts';
import { configureYandex, yandex } from '../src/providers/yandex.ts';

let failures = 0;

function check(condition: unknown, message: string) {
  if (condition) {
    console.log(`ok   ${message}`);
  } else {
    failures += 1;
    console.error(`FAIL ${message}`);
  }
}

const sc = await soundcloud.search('lofi', 3);
check(sc.length > 0, `soundcloud: поиск вернул ${sc.length} треков`);
check(sc.every((t) => t.title && t.artist && t.url), 'soundcloud: у каждого трека есть title/artist/url');

if (sc[0]) {
  const url = await soundcloud.streamUrl(sc[0]);
  check(url.startsWith('https://'), 'soundcloud: ссылка на поток получена');
  check(url.includes('.m3u8'), 'soundcloud: поток — HLS (.m3u8), прогрессивных больше нет');
}

const token = process.env.YANDEX_TOKEN;
if (!token) {
  console.log('skip yandex: нет YANDEX_TOKEN');
} else {
  configureYandex(token);
  const ym = await yandex.search('кино', 3);
  check(ym.length > 0, `yandex: поиск вернул ${ym.length} треков`);
  check(ym.every((t) => t.id.includes(':')), 'yandex: id в формате trackId:albumId');
  if (ym[0]) {
    const url = await yandex.streamUrl(ym[0]);
    check(url.includes('/get-mp3/'), 'yandex: подписанная ссылка на mp3 получена');
  }
}

console.log(failures ? `\n${failures} проверок упало` : '\nвсе проверки прошли');
process.exit(failures ? 1 : 0);
