import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { color, radius, type } from '../theme.ts';
import { formatCrossfade } from '../format.ts';

type Props = {
  value: number;
  max: number;
  onChange: (value: number) => void;
  /** Подпись справа: у кроссфейда «Выкл / 8 с», у seek — время. */
  formatValue?: (value: number) => string;
  label?: string;
};

const THUMB = 16;
const TRACK_HEIGHT = 4;

/**
 * Ползунок из §4. Значение меняется при перемещении, фиксируется на отпускании;
 * зона касания по высоте 48, track 4, thumb 16.
 */
export function Slider({ value, max, onChange, formatValue, label }: Props) {
  const reduced = useReducedMotion();
  const [width, setWidth] = useState(0);
  const thumbScale = useSharedValue(1);
  const [preview, setPreview] = useState<number>();
  const shown = preview ?? value;
  const ratio = max > 0 ? Math.min(1, Math.max(0, shown / max)) : 0;
  const position = Math.max(0, width - THUMB) * ratio;
  const thumbStyle = useAnimatedStyle(() => ({
    transform: [{ scale: thumbScale.value }],
  }));
  const fromX = (x: number) => Math.round(max * Math.min(1, Math.max(0, (x - THUMB / 2) / (width - THUMB))));
  const tap = Gesture.Tap().runOnJS(true).onEnd(({ x }, ok) => { if (ok) onChange(fromX(x)); });
  const pan = Gesture.Pan().runOnJS(true).activeOffsetX([-4, 4]).failOffsetY([-10, 10])
    .onStart(() => {
      if (!reduced) thumbScale.value = withTiming(1.15, { duration: 120 });
    })
    .onUpdate(({ x }) => setPreview(fromX(x)))
    .onEnd(({ x }, ok) => { if (ok) onChange(fromX(x)); })
    .onFinalize(() => {
      setPreview(undefined);
      if (!reduced) thumbScale.value = withTiming(1, { duration: 150 });
    });
  const enabled = max > 0 && width > THUMB;
  const gesture = Gesture.Race(pan.enabled(enabled), tap.enabled(enabled));
  return (
    <View>
      {!formatValue && <View style={styles.header}>
        <Text style={type.label}>{label}</Text>
        <Text style={type.caption}>{formatCrossfade(shown)}</Text>
      </View>}
      <GestureDetector gesture={gesture}>
        <View style={styles.hit} onLayout={e => setWidth(e.nativeEvent.layout.width)}
          accessible accessibilityRole="adjustable" accessibilityLabel={label}
          accessibilityValue={{ min: 0, now: Math.round(ratio * max), max: Math.ceil(max) }}
          accessibilityActions={[{name: 'increment'}, {name: 'decrement'}]}
          onAccessibilityAction={({ nativeEvent }) => onChange(Math.min(max, Math.max(0,
            shown + (nativeEvent.actionName === 'increment' ? 1 : -1))))}>
          <View style={styles.track}>
            <View style={[styles.fill, { width: position + THUMB / 2 }]} />
          </View>
          <Animated.View style={[styles.thumb, { left: position }, thumbStyle]} />
        </View>
      </GestureDetector>
      {formatValue && <View style={styles.header}>
        <Text style={type.caption}>{formatValue(shown)}</Text>
        <Text style={type.caption}>{formatValue(max)}</Text>
      </View>}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  hit: { height: 48, justifyContent: 'center' },
  track: {
    height: TRACK_HEIGHT,
    borderRadius: TRACK_HEIGHT / 2,
    backgroundColor: color.surface3,
    overflow: 'hidden',
  },
  fill: { height: TRACK_HEIGHT, backgroundColor: color.accent },
  thumb: {
    position: 'absolute',
    top: (48 - THUMB) / 2,
    width: THUMB,
    height: THUMB,
    borderRadius: radius.full,
    backgroundColor: color.accent,
  },
});
