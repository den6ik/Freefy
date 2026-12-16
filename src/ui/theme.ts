import type { TextStyle } from 'react-native';

/** Токены из docs/DESIGN.md §2. Ничего вне этой таблицы в коде не появляется. */
export const color = {
  background: '#0D0D12',
  surface: '#16161D',
  surface2: '#1E1E27',
  surface3: '#262631',
  border: '#2A2A35',
  accent: '#3A4DFF',
  onAccent: '#FFFFFF',
  accentText: '#93A4FF',
  text: '#F4F4F8',
  textSecondary: '#9494A6',
  error: '#FF6B6B',
  success: '#63D69B',
  scrim: '#00000099',
  shimmer: '#2E2E3A',
} as const;

export const radius = { sm: 12, md: 16, lg: 24, full: 9999 } as const;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, xxxl: 32, huge: 40, giant: 48 } as const;

export const size = {
  touch: 48,
  row: 64,
  miniPlayer: 64,
  tabBar: 64,
  toolbar: 56,
  artwork: 48,
  carouselCard: 128,
  genreCard: { width: 132, height: 88 },
} as const;

/** Роли типографики из §2.3. */
export const type: Record<'display' | 'title' | 'titleSmall' | 'body' | 'label' | 'caption', TextStyle> = {
  display: { fontSize: 32, lineHeight: 38, fontWeight: '700', color: color.text },
  title: { fontSize: 22, lineHeight: 28, fontWeight: '600', color: color.text },
  titleSmall: { fontSize: 16, lineHeight: 22, fontWeight: '600', color: color.text },
  body: { fontSize: 15, lineHeight: 22, fontWeight: '400', color: color.textSecondary },
  label: { fontSize: 13, lineHeight: 18, fontWeight: '500', color: color.text },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '400', color: color.textSecondary },
};

/** Motion-константы из §3. */
export const motion = {
  open: { damping: 18, stiffness: 190, mass: 0.9 },
  close: { damping: 22, stiffness: 210, mass: 0.9 },
  sheet: { damping: 20, stiffness: 200, mass: 1 },
  tabMs: 220,
  pushInMs: 240,
  pushOutMs: 200,
  staggerMs: 40,
  staggerMax: 8,
  pressScale: 0.97,
} as const;
