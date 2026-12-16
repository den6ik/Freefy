/** «3:42», «1:02:05». Нет данных — пустая строка, UI сам решает не рисовать. */
export function formatDuration(ms: number | undefined): string {
  if (!ms || ms < 0) return '';
  const total = Math.floor(ms / 1000);
  const seconds = total % 60;
  const minutes = Math.floor(total / 60) % 60;
  const hours = Math.floor(total / 3600);
  const pad = (value: number) => String(value).padStart(2, '0');
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${minutes}:${pad(seconds)}`;
}

export function formatTime(seconds: number): string {
  return formatDuration(Math.max(0, seconds) * 1000) || '0:00';
}

export function formatCrossfade(seconds: number): string {
  return seconds <= 0 ? 'Выкл' : `${seconds} с`;
}

export type HistoryGroup = 'Сегодня' | 'Вчера' | 'Ранее';

/** Группировка истории из §5.3: сегодня / вчера / ранее. */
export function historyGroup(playedAt: number, now = Date.now()): HistoryGroup {
  const startOfToday = new Date(now).setHours(0, 0, 0, 0);
  const startOfYesterday = startOfToday - 24 * 60 * 60 * 1000;
  if (playedAt >= startOfToday) return 'Сегодня';
  if (playedAt >= startOfYesterday) return 'Вчера';
  return 'Ранее';
}
