import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { Track } from '../../providers/types.ts';
import { Cover, SourceButton } from './Controls.tsx';
import { color, radius, size, space, type } from '../theme.ts';
import { ScalePress } from './ScalePress.tsx';

/** Секция с горизонтальной прокруткой из §4: карточки 128, snap, без индикатора. */
export function SectionCarousel({
  title,
  action,
  cardWidth = size.carouselCard,
  children,
}: {
  title: string;
  cardWidth?: number;
  action?: { label: string; onPress: () => void };
  children: ReactNode;
}) {
  return (
    <View>
      <View style={styles.header}>
        <Text style={[type.titleSmall, styles.title]}>{title}</Text>
        {action ? (
          <Pressable onPress={action.onPress} style={styles.action} accessibilityRole="button">
            <Text style={[type.label, styles.actionText]}>{action.label}</Text>
          </Pressable>
        ) : null}
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={cardWidth + space.md}
        decelerationRate="fast"
        contentContainerStyle={styles.content}
      >
        {children}
      </ScrollView>
    </View>
  );
}

export function ArtworkCard({
  track,
  onPress,
}: {
  track: Track;
  onPress: () => void;
}) {
  return (
    <View style={styles.card}>
      <ScalePress onPress={onPress} disabled={track.blocked} accessibilityLabel={track.title}>
        <Cover track={track} width={size.carouselCard} round={radius.md} />
        <Text style={[type.caption, styles.caption]} numberOfLines={1}>{track.title}</Text>
      </ScalePress>
      <View style={styles.source}><SourceButton track={track} /></View>
    </View>
  );
}

export function GenreCard({
  title,
  background,
  onPress,
}: {
  title: string;
  background: string;
  onPress: () => void;
}) {
  return (
    <ScalePress onPress={onPress} style={[styles.genre, { backgroundImage: background }]} accessibilityLabel={title}>
      <View style={styles.genreBlob} />
      <Text style={[type.titleSmall, styles.genreTitle]}>{title}</Text>
    </ScalePress>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.lg },
  title: { flex: 1 },
  action: { minHeight: size.touch, justifyContent: 'center', paddingLeft: space.md },
  actionText: { color: color.accentText },
  content: { paddingHorizontal: space.lg, gap: space.md, paddingVertical: space.md },
  card: { width: size.carouselCard },
  source: { position: 'absolute', top: 0, right: 0, borderRadius: radius.md, backgroundColor: color.scrim },
  caption: { marginTop: space.xs },
  genre: {
    width: size.genreCard.width,
    height: size.genreCard.height,
    borderRadius: radius.md,
    padding: space.md,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  genreBlob: {
    position: 'absolute',
    width: 96,
    height: 96,
    borderRadius: radius.full,
    right: -24,
    top: -32,
    backgroundColor: '#FFFFFF1A',
  },
  genreTitle: { color: color.onAccent },
});
