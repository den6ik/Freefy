import type { MusicProvider } from './types.ts';
import { ProviderError } from './types.ts';

/**
 * Локальные файлы пользователя (mp3/aac) как источник: поиска нет,
 * поток — это URI файла, выбранного в системном пикере.
 */
export const local: MusicProvider = {
  id: 'local',
  isReady: () => true,

  async search() {
    return [];
  },

  async streamUrl(track) {
    if (!track.localUri) throw new ProviderError('локальный файл недоступен', 'unavailable');
    return track.localUri;
  },
};
