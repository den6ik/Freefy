import { useCallback } from 'react';
import type { ReactNode } from 'react';
import { Pressable } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { color, motion } from '../theme.ts';

type Props = {
  children: ReactNode;
  onPress?: () => void;
  onLongPress?: () => void;
  accessibilityHint?: string;
  disabled?: boolean;
  selected?: boolean;
  accessibilityLabel?: string;
  accessibilityRole?: 'button' | 'tab' | 'link';
  style?: StyleProp<ViewStyle>;
  flex?: boolean;
};

/** Нажатие по §3: scale 0.97 (100 мс внутрь / 150 мс наружу), при reduceMotion — без масштаба. */
export function ScalePress({
  children,
  onPress,
  onLongPress,
  accessibilityHint,
  disabled,
  selected,
  accessibilityLabel,
  accessibilityRole = 'button',
  style,
  flex,
}: Props) {
  const reduced = useReducedMotion();
  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  const pressIn = useCallback(() => {
    if (!reduced) scale.value = withTiming(motion.pressScale, { duration: 100 });
  }, [reduced, scale]);

  const pressOut = useCallback(() => {
    if (!reduced) scale.value = withTiming(1, { duration: 150 });
  }, [reduced, scale]);

  return (
    <Pressable
      style={flex ? { flex: 1 } : undefined}
      onPress={onPress}
      onLongPress={onLongPress}
      accessibilityHint={accessibilityHint}
      onPressIn={pressIn}
      onPressOut={pressOut}
      disabled={disabled}
      accessibilityState={{ disabled, selected }}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel}
      android_ripple={{ color: color.surface3 }}
    >
      <Animated.View style={[style, animatedStyle]}>{children}</Animated.View>
    </Pressable>
  );
}
