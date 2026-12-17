import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { LayoutChangeEvent } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { color, radius, size, type } from '../theme.ts';

export type SegmentOption<T extends string> = { value: T; label: string };

/** SegmentedControl из §4: высота 48, активный сегмент — accent, смена фона 160 мс. */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
}: {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
}) {
  const reduced = useReducedMotion();
  const [width, setWidth] = useState(0);
  const selected = Math.max(0, options.findIndex((option) => option.value === value));
  const position = useSharedValue(selected);

  useEffect(() => {
    position.value = withTiming(selected, { duration: reduced ? 0 : 160 });
  }, [position, reduced, selected]);

  const onLayout = (event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width);

  const pillStyle = useAnimatedStyle(() => {
    const segment = width / options.length;
    return {
      width: Math.max(0, segment - 8),
      transform: [{ translateX: segment * position.value + 4 }],
    };
  });

  return (
    <View style={styles.wrap} onLayout={onLayout}>
      {width > 0 ? <Animated.View style={[styles.pill, pillStyle]} /> : null}
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable
            key={option.value}
            style={styles.segment}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(option.value)}
          >
            <Text numberOfLines={1} adjustsFontSizeToFit style={[type.label, styles.label, active && styles.labelActive]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    height: size.touch,
    borderRadius: radius.sm,
    backgroundColor: color.surface2,
    flexDirection: 'row',
    alignItems: 'center',
  },
  pill: {
    position: 'absolute',
    top: 4,
    bottom: 4,
    borderRadius: 8,
    backgroundColor: color.accent,
  },
  segment: { flex: 1, height: size.touch, alignItems: 'center', justifyContent: 'center' },
  label: { color: color.textSecondary },
  labelActive: { color: color.onAccent },
});
