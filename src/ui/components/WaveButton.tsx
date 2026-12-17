import { memo, useEffect } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import Icon from '@expo/vector-icons/MaterialCommunityIcons';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { usePlayer } from '../../player/PlayerProvider.tsx';
import { color, radius, space, type } from '../theme.ts';
import { feedback, IconButton, styles } from './Controls.tsx';
import { SecondaryButton } from './EmptyState.tsx';
import { ScalePress } from './ScalePress.tsx';

const Waves = memo(function Waves({ playing }: { playing: boolean }) {
  const phase = useSharedValue(0);
  const reduced = useReducedMotion();
  useEffect(() => {
    phase.value = !playing || reduced ? 0 : withRepeat(withTiming(1, { duration: 2600 }), -1, true);
  }, [phase, playing, reduced]);
  const drift = useAnimatedStyle(() => ({
    transform: [{ translateY: phase.value * 10 }, { rotate: (phase.value * 6 - 3) + 'deg' }],
  }));
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, drift]}>
      {Array.from({ length: 14 }, (_, i) =>
        <View key={i} style={[local.arc, {
          top: 70 + i * 4, left: '-17%', borderColor: '#B0AAFF66',
          transform: [{ rotate: (-16 + i * 1.65) + 'deg' }],
        }]} />)}
      {Array.from({ length: 12 }, (_, i) =>
        <View key={i} style={[local.arc, {
          bottom: 69 + i * 4, right: '-21%', borderColor: '#70E8FF66',
          transform: [{ rotate: (20 - i * 2) + 'deg' }],
        }]} />)}
    </Animated.View>
  );
});

export function WaveButton() {
  const { wave, playing, loading, toggle, error, retry } = usePlayer();
  const active = wave.active;
  const pending = active ? loading && !playing : wave.busy;
  const paused = !active || !playing;
  function press() {
    feedback();
    if (!active) wave.start();
    else if (error) retry();
    else toggle();
  }
  return (
    <View style={styles.inset}>
      <View style={local.card}>
        <Waves playing={active && playing} />
        <ScalePress onPress={press} disabled={pending} style={local.main}
          accessibilityLabel={paused ? 'Включить Мою волну' : 'Приостановить Мою волну'}>
          <View style={local.title}>
            {pending ? <ActivityIndicator color={color.onAccent} size="large" /> :
              <Icon name={paused ? 'play' : 'pause'} size={44} color={color.onAccent} />}
            <Text style={type.display}>Моя волна</Text>
          </View>
          <Text style={local.source}>SoundCloud</Text>
        </ScalePress>
        <View style={local.refresh}>
          <IconButton icon="refresh" label="Обновить Мою волну" disabled={wave.busy}
            onPress={() => { feedback(); wave.start(); }} />
        </View>
      </View>
      {wave.error && <Text style={styles.error}>{wave.error}</Text>}
      {wave.error && <SecondaryButton label="Обновить волну" onPress={() => wave.start()} />}
    </View>
  );
}

const local = StyleSheet.create({
  card: { overflow: 'hidden', borderRadius: radius.lg, backgroundColor: '#282068',
    backgroundImage: 'linear-gradient(125deg, #1B5188 0%, #27226D 39%, #492888 68%, #923275 100%)' },
  arc: { position: 'absolute', width: '136%', height: 224, borderRadius: 180, borderWidth: 1 },
  main: { height: 184, justifyContent: 'center', alignItems: 'center', gap: space.xs },
  title: { flexDirection: 'row', alignItems: 'center', paddingRight: space.md },
  source: { ...type.label, color: color.text },
  refresh: { position: 'absolute', top: space.xs, right: space.xs, borderRadius: radius.full,
    backgroundColor: '#19113666' },
});
