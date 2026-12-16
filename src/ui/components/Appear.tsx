import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';
import { motion } from '../theme.ts';

/**
 * Появление строки списка: 240 мс, задержка index × 40 мс (не больше 8 строк),
 * при reduceMotion список появляется целиком.
 */
export function Appear({
  index = 0,
  children,
  style,
}: {
  index?: number;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const reduced = useReducedMotion();
  if (reduced) return <Animated.View style={style}>{children}</Animated.View>;
  const delay = Math.min(index, motion.staggerMax) * motion.staggerMs;
  return (
    <Animated.View entering={FadeInDown.duration(240).delay(delay)} style={style}>
      {children}
    </Animated.View>
  );
}
