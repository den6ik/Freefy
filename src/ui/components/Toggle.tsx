import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  interpolate,
  interpolateColor,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { color, radius, size } from '../theme.ts';

const TRACK_WIDTH = 52;
const TRACK_HEIGHT = 32;

/** Material 3 toggle из §4: track 52×32, thumb 16→24, зона касания 48×48. */
export function Toggle({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  const reduced = useReducedMotion();
  const value = useSharedValue(on ? 1 : 0);

  useEffect(() => {
    value.value = withTiming(on ? 1 : 0, { duration: reduced ? 0 : 200 });
  }, [on, reduced, value]);

  const trackStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(value.value, [0, 1], [color.surface3, color.accent]),
  }));

  const thumbStyle = useAnimatedStyle(() => ({
    width: interpolate(value.value, [0, 1], [16, 24]),
    height: interpolate(value.value, [0, 1], [16, 24]),
    transform: [{ translateX: interpolate(value.value, [0, 1], [8, 20]) }],
  }));

  return (
    <Pressable
      style={styles.hit}
      accessibilityRole="switch"
      accessibilityState={{ checked: on }}
      onPress={() => onChange(!on)}
    >
      <Animated.View style={[styles.track, trackStyle]}>
        <Animated.View style={[styles.thumb, thumbStyle]} />
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hit: { width: size.touch, height: size.touch, alignItems: 'center', justifyContent: 'center' },
  track: { width: TRACK_WIDTH, height: TRACK_HEIGHT, borderRadius: radius.full, justifyContent: 'center' },
  thumb: {
    borderRadius: radius.full,
    backgroundColor: color.onAccent,
    marginLeft: -4,
  },
});
