# Freefy — архитектура

## 1. Стек

Expo SDK 58, React Native 0.88, TypeScript strict, `expo-audio`, AsyncStorage. Без навигационной библиотеки: пока два экрана, табы появятся на этапе очереди.

## 2. Структура

```
App.tsx                  — экраны поиска и настроек, композиция
src/
  providers/
    types.ts             — Track, MusicProvider, ProviderError
    soundcloud.ts        — client_id из бандла, поиск, HLS
    yandex.ts            — OAuth-токен, поиск, подписанный mp3
    index.ts             — реестр + параллельный searchAll
  player/usePlayer.ts    — expo-audio, аудио-режим, lock screen
  settings.ts            — токен в AsyncStorage
scripts/smoke.mts        — живой контрактный прогон API
```

Правило: провайдер не знает про UI и React. Это позволяет проверять его обычным Node-скриптом без эмулятора.

## 3. Контракт провайдера

```ts
type MusicProvider = {
  id: 'soundcloud' | 'yandex';
  isReady(): boolean;
  search(query: string, limit?: number): Promise<Track[]>;
  streamUrl(track: Track): Promise<string>;
};

type Track = {
  provider; id; title; artist; artwork?; durationMs?; url;
};
```

`url` — публичная ссылка на трек, обязательна для атрибуции: в интерфейсе у каждой строки есть переход на источник.

`streamUrl` возвращает готовую ссылку на поток:
- SoundCloud — `.m3u8` (HLS, `aac_96k`), прогрессивных потоков API больше не отдаёт;
- Яндекс — `https://{host}/get-mp3/{s}/{ts}{path}`, подпись из XML `download-info`, живёт ограниченное время.

Ссылки короткоживущие, поэтому резолв делается **в момент запуска трека**, а не при поиске.

## 4. Поток данных

```
UI (App.tsx)
  └─ searchAll(query, enabled)          — Promise.all по провайдерам
       └─ provider.search()             — fetch → Track[]
  └─ play(track)
       └─ provider.streamUrl(track)     — резолв потока
            └─ player.replace({ uri })  — expo-audio
                 └─ setActiveForLockScreen(true, metadata)
```

Ошибка одного провайдера возвращается рядом с результатом (`SearchResult.error`), а не рушит весь экран.

## 5. Плеер

- `setAudioModeAsync({ playsInSilentMode, shouldPlayInBackground, interruptionMode: 'doNotMix' })` — фон и корректные прерывания.
- `setActiveForLockScreen` обязателен на Android: без него система глушит звук через ~3 минуты в фоне.
- Метаданные (title/artist/artwork) уходят в lock screen и уведомление.
- Состояние (`playing`, `current`) читается из хуков `expo-audio`, не дублируется вручную.

Очередь пока отсутствует: `usePlayer` играет один трек.

## 6. Провайдеры: детали

### SoundCloud
1. `GET https://soundcloud.com/` → список `a-v2.sndcdn.com/assets/*.js`.
2. В бандлах ищется `client_id:"<32 hex>"`.
3. Кэш на час в памяти; при 401/403 кэш сбрасывается.
4. Поиск: `api-v2.soundcloud.com/search/tracks`.
5. Поток: `GET /tracks/{id}` → `media.transcodings` → HLS → `playlist`-эндпоинт → `.m3u8`.
6. Треки с `access=blocked` / `policy=BLOCK` отфильтрованы.

### Яндекс.Музыка
1. Токен из настроек (`OAuth <token>`).
2. Поиск: `GET /search?type=track`.
3. ID трека — `trackId:albumId`.
4. Поток: `GET /tracks/{id}/download-info` → выбрать mp3 с максимальным битрейтом → `GET downloadInfoUrl` (XML) → собрать подписанный URL.

### Spotify
Не реализован. `open.spotify.com/get_access_token` отдаёт 403, а воспроизведение требует DRM. Возможен только deep link в официальное приложение.

## 7. Хранение

AsyncStorage: OAuth-токен Яндекса, позже — история и избранное. Аудио не кэшируется. Обложки грузятся напрямую из CDN провайдеров.

## 8. Ошибки

`ProviderError` с видом `auth | network | unavailable | parse`. UI показывает текст ошибки под списком; ошибки провайдеров не смешиваются с ошибками плеера.

Сценарии, которые обязаны быть понятными: нет токена Яндекса, токен отклонён, трек недоступен, SoundCloud не отдал client_id.

## 9. Проверка

- `npm run smoke` — живой прогон: поиск + получение ссылки на поток. Ловит смену схемы API.
- `npm run typecheck` — строгая типизация, `erasableSyntaxOnly` (код провайдеров запускается Node без сборки).
- Ручная проверка на устройстве: фон, экран блокировки, наушники.

## 10. Осознанные упрощения

- Нет навигационной библиотеки — два экрана переключаются состоянием.
- Нет очереди, плейлистов, избранного — следующий этап.
- Нет офлайн-кэша: играем только поток.
