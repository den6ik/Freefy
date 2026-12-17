import type { Track } from '../providers/types.ts';
import { audioFormat, directAudio, originalUrl } from './offline.ts';

export async function saveAudio(source: string | Track, files: Track[]): Promise<Track> {
  const track = typeof source === 'string' ? directAudio(source) : source;
  const url = typeof source === 'string' ? source.trim() : originalUrl(track);
  if (!url) throw new Error('Скачивание недоступно');
  const fs = await import('expo-file-system/legacy');
  if (!fs.documentDirectory) throw new Error('Нет локального хранилища');
  const existing = files.find(item => item.provider === track.provider && item.id === track.id);
  if (existing?.localUri && (await fs.getInfoAsync(existing.localUri)).exists) return existing;
  const base = fs.documentDirectory + 'freefy-' + Date.now();
  const temp = base + '.part';
  try {
    const result = await fs.downloadAsync(url, temp);
    if (result.status !== 200) throw new Error('Файл недоступен');
    const header = await fs.readAsStringAsync(temp, { encoding: fs.EncodingType.Base64, position: 0, length: 12 });
    const format = audioFormat(header);
    if (!format) throw new Error('Формат не поддерживается');
    const localUri = base + '.' + format;
    await fs.moveAsync({ from: temp, to: localUri });
    return { ...track, localUri };
  } finally {
    await fs.deleteAsync(temp, { idempotent: true }).catch(() => {});
  }
}
