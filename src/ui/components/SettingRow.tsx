import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { color, size, space, type } from '../theme.ts';
import type { IconName } from '../icons.ts';

/** SettingRow из §4: minHeight 56, иконка 24, заголовок + пояснение, trailing. */
export function SettingRow({
  icon,
  title,
  description,
  trailing,
  onPress,
  divider = true,
}: {
  icon?: IconName;
  title: string;
  description?: string;
  trailing?: ReactNode;
  onPress?: () => void;
  divider?: boolean;
}) {
  const content = (
    <View style={styles.row}>
      {icon ? (
        <MaterialCommunityIcons name={icon} size={24} color={color.textSecondary} style={styles.icon} />
      ) : null}
      <View style={styles.text}>
        <Text style={type.label}>{title}</Text>
        {description ? <Text style={[type.caption, styles.description]}>{description}</Text> : null}
      </View>
      {trailing}
    </View>
  );

  return (
    <View>
      {onPress ? (
        <Pressable onPress={onPress} accessibilityRole="button" android_ripple={{ color: color.surface3 }}>
          {content}
        </Pressable>
      ) : (
        content
      )}
      {divider ? <View style={styles.divider} /> : null}
    </View>
  );
}

export function GroupTitle({ children }: { children: string }) {
  return <Text style={styles.group}>{children}</Text>;
}

const styles = StyleSheet.create({
  row: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
  },
  icon: { marginRight: space.md },
  text: { flex: 1 },
  description: { marginTop: 2 },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: color.border,
    marginLeft: 56,
  },
  group: {
    ...type.caption,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginTop: space.xxl,
    marginBottom: space.xs,
    paddingHorizontal: space.lg,
  },
});
