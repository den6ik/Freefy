import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import type { Track } from '../../providers/types.ts';
import { color, radius, size, space, type } from '../theme.ts';
import { formatDuration } from '../format.ts';
import { ScalePress } from './ScalePress.tsx';
import { Cover, SourceButton } from './Controls.tsx';

/** Индикатор играющего трека: три столбика, при reduceMotion — статичные. */
function PlayingBars() {
  const reduced = useReducedMotion();
  const opacity = useSharedValue(1);

  useEffect(() => {
    opacity.value = reduced ? 1 : withRepeat(withTiming(0.4, { duration: 600 }), -1, true);
  }, [opacity, reduced]);

  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return (
    <Animated.View style={[styles.bars, style]}>
      <View style={[styles.bar, { height: 8 }]} />
      <View style={[styles.bar, { height: 14 }]} />
      <View style={[styles.bar, { height: 6 }]} />
    </Animated.View>
  );
}

/**
 * TrackRow из §4: вся строка играет трек, кнопка источника — отдельная зона 48×48.
 * Blocked-строка disabled и не запускает воспроизведение.
 */
export function TrackRow({
  track,
  playing = false,
  compact,
  onPress,
}: {
  track: Track;
  playing?: boolean;
  compact?: boolean;
  onPress: () => void;
}) {
  const blocked = track.blocked === true;

  return (
    <View style={styles.row}>
      <ScalePress flex onPress={onPress} disabled={blocked} style={[styles.main, blocked && styles.blocked]}>
        <Cover track={track} width={compact ? 40 : size.artwork} />
        <View style={styles.text}>
          <Text style={[type.titleSmall, playing && !blocked && styles.playingTitle]} numberOfLines={1}>
            {track.title}
          </Text>
          <Text style={type.body} numberOfLines={1}>{track.artist}</Text>
          {blocked && <Text style={[type.caption, styles.blockedText]} numberOfLines={1}>Недоступен в источнике</Text>}
        </View>
        {playing && !blocked ? <PlayingBars /> : null}
        {!playing && !blocked && track.durationMs ? (
          <Text style={[type.caption, styles.duration]}>{formatDuration(track.durationMs)}</Text>
        ) : null}
        {blocked && <MaterialCommunityIcons name="music-note-off" size={20} color={color.textSecondary} />}
      </ScalePress>
      <SourceButton track={track.yandexUrl ? { ...track, url: track.yandexUrl } : track} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    height: size.row,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: space.lg,
  },
  main: { flexDirection: 'row', alignItems: 'center', height: size.row },
  text: { flex: 1, marginHorizontal: space.md, justifyContent: 'center' },
  playingTitle: { color: color.accentText },
  blockedText: { color: color.error },
  blocked: { opacity: 0.38 },
  duration: { marginRight: space.xs },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 2, height: 14, marginRight: space.xs },
  bar: { width: 3, borderRadius: 2, backgroundColor: color.accentText },
});
