# SoundCloud API — проверенные факты

Проверено вживую 16.12.2026. Всё ниже подтверждено запросами, не взято из документации.

## client_id

Лежит в бандлах веб-плеера, не выдаётся через API:
1. `GET https://soundcloud.com/`
2. вытащить `src="https://a-v2.sndcdn.com/assets/*.js"` (сейчас ~9 файлов)
3. в бандлах найти `client_id:"<32 hex>"`
4. кэшировать на час

## Поиск

```
GET https://api-v2.soundcloud.com/search/tracks?q=<query>&client_id=<cid>&limit=<n>
```
Поле `collection[].policy`: `ALLOW` | `BLOCK`. Треки с `BLOCK` **не играют** — фильтровать.
Поле `access` бывает пустым, ориентироваться на `policy`.

## Тренды / «Моя волна» без токена

```
GET https://api-v2.soundcloud.com/charts?kind=trending&genre=soundcloud:genres:all-music&client_id=<cid>&limit=<n>
```
Ответ: `collection[].track` (не `collection[]`!). Треки тоже фильтровать по `policy`.

Жанры для карусели подборок: `soundcloud:genres:all-music`, `soundcloud:genres:electronic`,
`soundcloud:genres:hiphoprap`, `soundcloud:genres:alternativerock`, `soundcloud:genres:ambient`,
`soundcloud:genres:chillhop`, `soundcloud:genres:jazzblues`, `soundcloud:genres:classical`.

## Публичные лайки

По ссылке на профиль Freefy получает страницы `track_likes`. Пользовательский токен SoundCloud не требуется. На главной похожие треки подбираются по истории, лайкам и оценкам.

## Поток (воспроизведение)

```
GET https://api-v2.soundcloud.com/tracks/{id}?client_id=<cid>
→ media.transcodings[]
   preset: aac_160k | aac_96k | abr_sq   (все protocol=hls)
GET {transcoding.url}?client_id=<cid>
→ { url: "https://playback.media-streaming.soundcloud.cloud/....m3u8" }
```

Прогрессивных (`progressive`) потоков больше нет — только HLS. HEAD-запрос к `.m3u8` возвращает 405, это норма: проверять GET.

Набор пресетов зависит от трека: у части только `aac_96k` + `abr_sq`, у части есть `aac_160k`.
Логика качества:
- «Высокое»: `aac_160k` → `abr_sq` → любой HLS
- «Экономное»: `aac_96k` → любой HLS

## Чего нет

- Прогрессивного mp3.
- Доступа к закрытым лайкам без авторизации. Публичные лайки доступны по ссылке на профиль.
- Сохранения HLS-потоков. Для скачивания используется отдельная ссылка на оригинал, если автор разрешил скачивание.
