import { StyleSheet, Text, View } from 'react-native';
import type { ReactNode } from 'react';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { color, radius, size, space, type } from '../theme.ts';
import type { IconName } from '../icons.ts';
import { ScalePress } from './ScalePress.tsx';

/** EmptyState из §4: иконка 48, заголовок, текст, опциональная primary-кнопка. */
export function EmptyState({
  icon,
  title,
  text,
  actionLabel,
  onAction,
  children,
}: {
  icon: IconName;
  title: string;
  text?: string;
  actionLabel?: string;
  onAction?: () => void;
  children?: ReactNode;
}) {
  return (
    <View style={styles.wrap}>
      <MaterialCommunityIcons name={icon} size={48} color={color.textSecondary} />
      <Text style={[type.titleSmall, styles.title]}>{title}</Text>
      {text ? <Text style={[type.body, styles.text]}>{text}</Text> : null}
      {actionLabel && onAction ? (
        <ScalePress onPress={onAction} style={styles.button}>
          <Text style={styles.buttonText}>{actionLabel}</Text>
        </ScalePress>
      ) : null}
      {children}
    </View>
  );
}

export function PrimaryButton({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <ScalePress onPress={onPress} disabled={disabled} style={[styles.button, disabled && styles.disabled]}>
      <Text style={styles.buttonText}>{label}</Text>
    </ScalePress>
  );
}

export function SecondaryButton({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <ScalePress onPress={onPress} disabled={disabled} style={[styles.secondary, disabled && styles.disabled]}>
      <Text style={[styles.buttonText, { color: color.accentText }]}>{label}</Text>
    </ScalePress>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'center', padding: space.xxl },
  title: { marginTop: space.md, textAlign: 'center' },
  text: { marginTop: space.xs, textAlign: 'center' },
  button: {
    marginTop: space.lg,
    minHeight: size.touch,
    paddingHorizontal: space.lg,
    borderRadius: radius.sm,
    backgroundColor: color.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondary: {
    marginTop: space.md,
    minHeight: size.touch,
    paddingHorizontal: space.lg,
    borderRadius: radius.sm,
    backgroundColor: color.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { ...type.label, fontWeight: '600', color: color.onAccent },
  disabled: { opacity: 0.38 },
});
