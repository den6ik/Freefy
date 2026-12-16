import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { color, radius, size, space } from '../theme.ts';

/** Shimmer из §4: opacity 0.5↔1 за 1200 мс; при reduceMotion — статично. */
function useShimmer() {
  const reduced = useReducedMotion();
  const opacity = useSharedValue(0.5);

  useEffect(() => {
    if (reduced) {
      opacity.value = 1;
      return;
    }
    opacity.value = withRepeat(withTiming(1, { duration: 1200 }), -1, true);
  }, [opacity, reduced]);

  return useAnimatedStyle(() => ({ opacity: opacity.value }));
}

export function SkeletonBlock({
  width,
  height,
  round = radius.sm,
}: {
  width: number | `${number}%`;
  height: number;
  round?: number;
}) {
  const style = useShimmer();
  return (
    <Animated.View
      style={[styles.block, { width, height, borderRadius: round }, style]}
    />
  );
}

/** Скелетон строки трека: габариты ровно как у TrackRow. */
export function SkeletonRow() {
  const style = useShimmer();
  return (
    <View style={styles.row}>
      <Animated.View style={[styles.cover, style]} />
      <View style={styles.text}>
        <Animated.View style={[styles.line, { width: 160 }, style]} />
        <Animated.View style={[styles.line, { width: 96, marginTop: 8 }, style]} />
      </View>
    </View>
  );
}

export function SkeletonSquare() {
  const style = useShimmer();
  return <Animated.View style={[styles.square, style]} />;
}

const styles = StyleSheet.create({
  block: { backgroundColor: color.surface2 },
  row: { height: size.row, flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.lg },
  cover: { width: size.artwork, height: size.artwork, borderRadius: 8, backgroundColor: color.surface2 },
  text: { marginLeft: space.md, flex: 1 },
  line: { height: 12, borderRadius: 6, backgroundColor: color.surface2 },
  square: {
    width: size.carouselCard,
    height: size.carouselCard,
    borderRadius: radius.md,
    backgroundColor: color.surface2,
  },
});
