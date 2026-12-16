export type ProviderId = 'soundcloud' | 'yandex';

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
};

export type MusicProvider = {
  id: ProviderId;
  /** Провайдер появился хотя бы с токеном/настройками. */
  isReady(): boolean;
  search(query: string, limit?: number): Promise<Track[]>;
  /** Прямая ссылка на поток (HLS или mp3), пригодная для ExoPlayer. */
  streamUrl(track: Track): Promise<string>;
};

export type ProviderErrorKind = 'auth' | 'network' | 'unavailable' | 'parse';

export class ProviderError extends Error {
  readonly kind: ProviderErrorKind;

  constructor(message: string, kind: ProviderErrorKind) {
    super(message);
    this.kind = kind;
  }
}
