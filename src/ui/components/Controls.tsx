import { useState } from 'react';
import { Alert, Image, Linking, StyleSheet, Text, View } from 'react-native';
import Icon from '@expo/vector-icons/MaterialCommunityIcons';
import * as Haptics from 'expo-haptics';
import type { Track } from '../../providers/types.ts';
import type { IconName } from '../icons.ts';
import { color, radius, size, space, type } from '../theme.ts';
import { ScalePress } from './ScalePress.tsx';

export function feedback(medium = false) {
  const style = medium ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light;
  void Haptics.impactAsync(style).catch(() => undefined);
}

type Action = {
  icon: IconName;
  label: string;
  onPress: () => void;
  active?: boolean;
  showLabel?: boolean;
  disabled?: boolean;
};

export function IconButton({ icon, label, onPress, active, showLabel, disabled }: Action) {
  const tint = active ? color.accentText : color.text;
  return (
    <ScalePress onPress={onPress} disabled={disabled} accessibilityLabel={label}
      style={[styles.button, disabled && { opacity: 0.38 }]}>
      <Icon name={icon} size={24} color={tint} />
      {showLabel && <Text style={[type.label, { color: tint }]}>{label}</Text>}
    </ScalePress>
  );
}

export function openSource(track: Track) {
  if (track.provider === 'local') return Alert.alert('Локальный файл', track.url);
  void Linking.openURL(track.url).catch(() => Alert.alert('Не удалось открыть источник'));
}

export function SourceButton({ track, full }: { track: Track; full?: boolean }) {
  const local = track.provider === 'local';
  return (
    <ScalePress onPress={() => openSource(track)} accessibilityRole={local ? 'button' : 'link'}
      accessibilityLabel={'Источник: ' + track.title} style={styles.button}>
      <Icon name={local ? 'file-music' : 'open-in-new'} size={full ? 24 : 20} color={color.accentText} />
      {full && <Text style={[type.label, { color: color.accentText }]}>Источник</Text>}
    </ScalePress>
  );
}

export function Cover({ track, width, round = 8 }: { track: Track; width: number; round?: number }) {
  const [failed, setFailed] = useState<string>();
  const style = { width, height: width, borderRadius: round, backgroundColor: color.surface2 };
  if (track.artwork && failed !== track.artwork) {
    return <Image source={{ uri: track.artwork }} style={style} onError={() => setFailed(track.artwork)} />;
  }
  return (
    <View style={[style, styles.center]}>
      <Icon name="music-note" size={width > 128 ? 48 : 20} color={color.textSecondary} />
    </View>
  );
}

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.background },
  center: { alignItems: 'center', justifyContent: 'center' },
  inset: { paddingHorizontal: space.lg },
  button: { minWidth: size.touch, minHeight: size.touch, flexDirection: 'row', gap: space.sm,
    alignItems: 'center', justifyContent: 'center' },
  input: { height: size.touch, borderRadius: radius.sm, backgroundColor: color.surface2 },
  toolbar: { height: size.toolbar, flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between', paddingHorizontal: space.sm },
  error: { ...type.caption, color: color.error, marginTop: space.sm },
});
