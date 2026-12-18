export type ProviderId = 'soundcloud' | 'yandex' | 'local';

/** Качество потока: у SoundCloud два реальных HLS-пресета. */
export type StreamQuality = 'high' | 'economy';

export type Track = {
  provider: ProviderId;
  /** Идентификатор внутри провайдера. Для Яндекса — "trackId:albumId". */
  id: string;
  title: string;
  artist: string;
  artwork?: string;
  durationMs?: number;
  /** Публичная ссылка — обязательна для атрибуции. */
  url: string;
  /** Для импортированной записи SoundCloud сохраняем ссылку на исходный трек Яндекса. */
  yandexUrl?: string;
  yandexQuery?: Pick<Track, 'title' | 'artist' | 'durationMs'>;
  /** Локальный файл пользователя: играется напрямую, без сети. */
  localUri?: string;
  downloadable?: boolean;
  /** Трек есть в выдаче, но источник его не отдаёт для воспроизведения. */
  blocked?: boolean;
};

export type MusicProvider = {
  id: ProviderId;
  /** Провайдер появился хотя бы с токеном/настройками. */
  isReady(): boolean;
  search(query: string, limit?: number, offset?: number): Promise<Track[]>;
  /** Прямая ссылка на поток (HLS или mp3), пригодная для ExoPlayer. */
  streamUrl(track: Track, quality?: StreamQuality): Promise<string>;
};

export type ProviderErrorKind = 'auth' | 'network' | 'unavailable' | 'parse';

export class ProviderError extends Error {
  readonly kind: ProviderErrorKind;

  constructor(message: string, kind: ProviderErrorKind) {
    super(message);
    this.kind = kind;
  }
}
