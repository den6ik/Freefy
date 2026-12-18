import { memo, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Icon from '@expo/vector-icons/MaterialCommunityIcons';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  FadeIn, FadeOut, SlideInDown, SlideOutDown, interpolate, useAnimatedStyle, useReducedMotion,
  useSharedValue, withRepeat, withSpring, withTiming, type SharedValue,
} from 'react-native-reanimated';
import { usePlayer, useSelection } from '../../player/PlayerProvider.tsx';
import { useLibrary } from '../../state/library.tsx';
import { offersOriginal } from '../../providers/soundcloud.ts';
import type { Track } from '../../providers/types.ts';
import { Cover, IconButton, SourceButton, feedback, styles } from '../components/Controls.tsx';
import { ScalePress } from '../components/ScalePress.tsx';
import { Slider } from '../components/Slider.tsx';
import { EmptyState } from '../components/EmptyState.tsx';
import { TrackList } from '../components/TrackList.tsx';
import { formatTime } from '../format.ts';
import { color, motion, radius, size, space, type } from '../theme.ts';
import { swipeDirection } from '../swipe.ts';

export type PlayerView = 'mini' | 'full' | 'queue';
type Frame = { width: number; height: number; bottom: number };
type PanelProps = Frame & { view: PlayerView; show: (view: PlayerView) => void };
type Player = ReturnType<typeof usePlayer>;

function PlayButton({ player, mini }: { player: Player; mini?: boolean }) {
  const { loading, error, retry, playing, toggle } = player;
  const icon = error ? 'refresh' : playing ? 'pause' : 'play';
  const label = error ? 'Повторить' : playing ? 'Пауза' : 'Воспроизвести';
  const reduced = useReducedMotion();
  return (
    <ScalePress accessibilityLabel={label} disabled={(loading && !playing) || player.current?.blocked}
      onPress={() => { feedback(); if (error) retry(); else toggle(); }}
      style={mini ? styles.button : local.play}>
      {loading && !playing ? <ActivityIndicator color={color.onAccent} /> : (
        <Animated.View key={icon} entering={reduced ? undefined : FadeIn.duration(120)}
          exiting={reduced ? undefined : FadeOut.duration(120)}>
          <Icon name={icon} size={mini ? 24 : 32} color={color.onAccent} />
        </Animated.View>
      )}
    </ScalePress>
  );
}

function useTrackSwipe() {
  const { queue, currentIndex, playList, next } = usePlayer();
  const offset = useSharedValue(0);
  const reduced = useReducedMotion();
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: offset.value }] }));
  const gesture = Gesture.Pan().runOnJS(true).activeOffsetX([-12, 12]).failOffsetY([-16, 16])
    .onUpdate(e => {
      if (!reduced) offset.value = Math.max(-48, Math.min(48, e.translationX * 0.32));
    })
    .onEnd((e, success) => {
      const direction = swipeDirection(e.translationX, e.translationY, e.velocityX);
      if (!success || !direction || !queue.length) return;
      feedback();
      // Кнопка «Назад» может перемотать к началу, а жест всегда выбирает предыдущую запись.
      if (direction === 'next') next();
      else playList(queue, (currentIndex + queue.length - 1) % queue.length);
    })
    .onFinalize(() => { offset.value = reduced ? 0 : withTiming(0, { duration: 150 }); });
  return { gesture, style };
}

function MiniPlayer({ track, open, bottom, progress }: {
  track: Track; open: () => void; bottom: number; progress: SharedValue<number>;
}) {
  const player = usePlayer();
  const { error, retry, durationSec, positionSec, loading } = player;
  const reduced = useReducedMotion();
  const pulse = useSharedValue(1);
  useEffect(() => {
    pulse.value = loading && !reduced ? withRepeat(withTiming(0.6, { duration: 900 }), -1, true) : 1;
  }, [loading, reduced, pulse]);
  const cover = useAnimatedStyle(() => ({ opacity: pulse.value }));
  const fade = useAnimatedStyle(() => ({ opacity: Math.max(0, 1 - progress.value * 2.5) }));
  const swipe = useTrackSwipe();
  const up = Gesture.Pan().runOnJS(true).activeOffsetY(-12).failOffsetX([-12, 12]).onEnd((event, ok) => {
    if (ok && (event.translationY < -24 || event.velocityY < -500)) open();
  });
  const ratio = durationSec ? Math.min(1, positionSec / durationSec) : 0;
  return (
    <GestureDetector gesture={Gesture.Race(swipe.gesture, up)}>
      <Animated.View style={[local.mini, { bottom }, fade, swipe.style]}>
        <View style={[local.progress, { width: `${100 * ratio}%` }]} />
        <ScalePress flex onPress={error ? retry : open} style={local.summary}
          accessibilityLabel={(error ? 'Повторить: ' : 'Открыть плеер: ') + track.title}>
          <Animated.View style={cover}><Cover track={track} width={40} /></Animated.View>
          <View style={{ flex: 1 }}>
            <Text style={[type.label, { fontWeight: '600' }]} numberOfLines={1}>{track.title}</Text>
            <Text style={[type.caption, error && { color: color.error }]} numberOfLines={1}>
              {error || track.artist}
            </Text>
          </View>
        </ScalePress>
        <TrackActions mini />
        <PlayButton player={player} mini />
      </Animated.View>
    </GestureDetector>
  );
}

function NowPlaying() {
  const { wave } = usePlayer();
  return <Text style={type.caption}>{wave.active ? 'Моя волна' : 'Сейчас играет'}</Text>;
}

function WaveFeedback() {
  const { wave, next } = usePlayer();
  if (!wave.active) return null;
  return (
    <View>
      <View style={local.actions}>
        <IconButton showLabel icon="thumb-up-outline" active={wave.favorite}
          label={wave.favorite ? 'Нравится' : 'Больше такого'} onPress={() => { feedback(); wave.rate(true); }} />
        <IconButton showLabel icon="thumb-down-outline" label="Не моё"
          onPress={() => { feedback(); wave.rate(false); next(); }} />
      </View>
      {wave.error && <Text style={styles.error}>{wave.error}</Text>}
    </View>
  );
}

function TrackActions({ mini = false }: { mini?: boolean }) {
  const { liked, saved, source, saveTrack, toggleLike } = usePlayer();
  return <ActionButtons mini={mini} liked={liked} saved={saved} track={source}
    saveTrack={saveTrack} toggleLike={toggleLike} />;
}

const ActionButtons = memo(function ActionButtons({ mini, liked, saved, track, saveTrack, toggleLike }: {
  mini: boolean; liked: boolean; saved: boolean; track: Track | null; saveTrack: () => void; toggleLike: () => void;
}) {
  const { downloading, filesError } = useLibrary();
  const available = !!track && offersOriginal(track);
  const buttons = <>
    <IconButton icon={liked ? 'heart' : 'heart-outline'} active={liked} showLabel={!mini}
      disabled={!track} label={liked ? 'Убрать лайк' : 'Нравится'} onPress={() => { feedback(); toggleLike(); }} />
    <IconButton icon={saved ? 'check-circle' : downloading ? 'progress-download' : 'download'}
      active={saved} disabled={!track || saved || downloading} showLabel={!mini}
      label={saved ? 'Офлайн' : downloading ? 'Загрузка' : available ? 'Скачать' : 'Недоступно'}
      onPress={() => available ? saveTrack() : Alert.alert('Скачивание недоступно',
        'У этой записи нет доступного оригинала. Прямую ссылку на аудиофайл можно добавить в разделе «Файлы».')} />
  </>;
  if (mini) return buttons;
  return <View>
    <View style={local.actions}>{buttons}</View>
    {available && !saved && filesError && <Text style={styles.error}>{filesError}</Text>}
  </View>;
});

function VersionButton({ player }: { player: Player }) {
  const [searching, setSearching] = useState(false);
  if (player.source?.provider !== 'soundcloud' || player.source.localUri) return null;
  async function change() {
    setSearching(true);
    const message = await player.switchVersion();
    setSearching(false);
    if (message) Alert.alert('Другая версия', message);
  }
  return <IconButton showLabel icon="swap-horizontal" label={searching ? 'Поиск…' : 'Другая версия'}
    disabled={searching || player.loading} onPress={change} />;
}

function Controls({ track, queue }: { track: Track; queue: () => void }) {
  const player = usePlayer();
  const { repeat, shuffle, positionSec, durationSec, loading, error } = player;
  const left = player.queue.length - player.currentIndex - 1;
  const repeatLabel = { off: 'Повтор выключен', one: 'Повтор трека', all: 'Повтор очереди' };
  return (
    <View style={{ paddingVertical: space.xxl, paddingHorizontal: space.lg, gap: space.md }}>
      <View>
        <Text style={type.title} numberOfLines={2}>{track.title}</Text>
        <Text style={[type.body, { color: color.accentText }]} numberOfLines={1}>{track.artist}</Text>
      </View>
      <Slider label="Позиция воспроизведения" max={durationSec} value={positionSec} formatValue={formatTime}
        onChange={seconds => { if (!loading && !error) { feedback(); player.seek(seconds); } }} />
      <View style={local.controls}>
        <IconButton icon="shuffle" label="Перемешать" active={shuffle} onPress={player.toggleShuffle} />
        <IconButton icon="skip-previous" label="Предыдущий трек" onPress={player.prev} />
        <PlayButton player={player} />
        <IconButton icon="skip-next" label="Следующий трек" onPress={player.next} />
        <IconButton icon={repeat === 'one' ? 'repeat-once' : 'repeat'} label={repeatLabel[repeat]}
          active={repeat !== 'off'} onPress={player.cycleRepeat} />
      </View>
      <View style={local.actions}>
        <IconButton showLabel icon="playlist-music" label={left > 0 ? 'Очередь · ' + left : 'Очередь'} onPress={queue} />
        <VersionButton player={player} />
        <SourceButton track={player.source ?? track} full />
      </View>
      <WaveFeedback />
      {track.provider === 'yandex' && <Text style={type.caption}>
        {player.source ? 'Воспроизведение из SoundCloud' : loading ? 'Поиск в SoundCloud…' : 'Яндекс Музыка'}
      </Text>}
      <TrackActions />
      {loading && <Text style={type.caption}>Подготовка потока…</Text>}
      {error && <View>
        <Text style={styles.error}>{error}</Text>
        <ScalePress style={[styles.button, local.retry]} onPress={player.retry}>
          <Text style={[type.label, { color: color.error }]}>Повторить</Text>
        </ScalePress>
      </View>}
    </View>
  );
}

function Queue({ close }: { close: () => void }) {
  const { queue } = useSelection();
  const reduced = useReducedMotion();
  const down = Gesture.Pan().runOnJS(true).activeOffsetY(8).onEnd(e => {
    if (e.translationY > 48 || e.velocityY > 800) close();
  });
  return (
    <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: color.scrim }]}
        entering={FadeIn.duration(reduced ? 120 : 200)} exiting={FadeOut.duration(120)}>
        <Pressable style={{ flex: 1 }} accessibilityRole="button"
          accessibilityLabel="Закрыть очередь" onPress={close} />
      </Animated.View>
      <Animated.View style={local.sheet}
        entering={reduced ? FadeIn.duration(120) : SlideInDown.springify()
          .damping(motion.sheet.damping).stiffness(motion.sheet.stiffness)}
        exiting={reduced ? FadeOut.duration(120) : SlideOutDown.duration(200)}>
        <GestureDetector gesture={down}>
          <View>
            <View style={local.handle} />
            <View style={styles.toolbar}>
              <Text style={[type.titleSmall, { marginLeft: space.sm }]}>Очередь</Text>
              <Text style={type.caption}>Треков · {queue.length}</Text>
              <IconButton icon="chevron-down" label="Закрыть очередь" onPress={close} />
            </View>
          </View>
        </GestureDetector>
        <TrackList tracks={queue} compact empty={<EmptyState icon="playlist-play" title="Очередь пуста"
          text="Треки из списков играют по очереди." />} />
      </Animated.View>
    </View>
  );
}

function usePanel(open: boolean, frame: Frame, close: () => void) {
  const { width, height, bottom } = frame;
  const side = Math.max(96, Math.min(380, width - 48, height - 380));
  const reduced = useReducedMotion();
  const progress = useSharedValue(0);
  useEffect(() => {
    const target = open ? 1 : 0;
    progress.value = reduced ? target : withSpring(target, open ? motion.open : motion.close);
  }, [open, progress, reduced]);
  const drag = Gesture.Pan().runOnJS(true).activeOffsetY(12).failOffsetX([-12, 12])
    .onUpdate(e => {
      if (!reduced) progress.value = Math.max(0, 1 - e.translationY / height);
    })
    .onFinalize((e, success) => {
      if (success && (e.translationY > height * 0.25 || e.velocityY > 800)) {
        feedback(true);
        close();
      } else if (!reduced) progress.value = withSpring(1, motion.open);
    });
  const backdrop = useAnimatedStyle(() => ({ opacity: Math.min(1, progress.value * 1.5) }));
  const details = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0.4, 1], [0, 1], 'clamp'),
    transform: [{ translateY: 16 * (1 - progress.value) }],
  }));
  const hero = useAnimatedStyle(() => {
    const scale = 40 / side;
    const rest = 1 - progress.value;
    return {
      opacity: Math.min(1, progress.value * 4),
      borderRadius: radius.lg + rest * (8 / scale - radius.lg),
      transform: [
        { translateX: (40 - width / 2) * rest },
        { translateY: (height - bottom - 32 - size.toolbar - side / 2) * rest },
        { scale: 1 - (1 - scale) * rest },
      ],
    };
  });
  return { progress, side, backdrop, details, hero, drag };
}

export function PlayerPanel(props: PanelProps) {
  const { view, show, bottom } = props;
  const { current: selected, source } = useSelection();
  const current = source ?? selected;
  const full = view !== 'mini';
  const close = () => show('mini');
  const open = () => show('full');
  const queue = () => show('queue');
  const panel = usePanel(full, props, close);
  const swipe = useTrackSwipe();
  if (!current) return null;
  return (
    <>
      <View pointerEvents={full ? 'none' : 'box-none'} style={StyleSheet.absoluteFill} aria-hidden={full}>
        <MiniPlayer track={current} open={open} bottom={bottom} progress={panel.progress} />
      </View>
      <View style={StyleSheet.absoluteFill} pointerEvents={full ? 'auto' : 'none'} aria-hidden={!full}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.screen, panel.backdrop]} />
        <View style={{ flex: 1 }} aria-hidden={view === 'queue'}>
          <GestureDetector gesture={Gesture.Race(swipe.gesture, panel.drag)}>
            <View>
              <Animated.View style={[styles.toolbar, panel.details]}>
                <IconButton icon="chevron-down" label="Свернуть" onPress={close} />
                <NowPlaying />
                <IconButton icon="playlist-music" label="Очередь" onPress={queue} />
              </Animated.View>
              <Animated.View style={swipe.style}>
                <Animated.View style={[local.artwork, panel.hero]}>
                  <Cover track={current} width={panel.side} round={0} />
                </Animated.View>
              </Animated.View>
            </View>
          </GestureDetector>
          <Animated.View style={[{ flex: 1 }, panel.details]}>
            <ScrollView showsVerticalScrollIndicator={false}>
              <Controls track={current} queue={queue} />
            </ScrollView>
          </Animated.View>
        </View>
        {view === 'queue' && <Queue close={open} />}
      </View>
    </>
  );
}

const local = StyleSheet.create({
  mini: { position: 'absolute', left: space.sm, right: space.sm, height: size.miniPlayer,
    borderRadius: radius.md, backgroundColor: color.surface2, overflow: 'hidden', flexDirection: 'row',
    borderColor: color.border, borderWidth: StyleSheet.hairlineWidth, paddingRight: space.sm, alignItems: 'center' },
  summary: { height: size.miniPlayer, flexDirection: 'row', alignItems: 'center', paddingLeft: space.md, gap: space.md },
  progress: { position: 'absolute', top: 0, left: 0, height: 3, backgroundColor: color.accent },
  play: { width: 64, height: 64, borderRadius: radius.full, backgroundColor: color.accent,
    alignItems: 'center', justifyContent: 'center' },
  artwork: { alignSelf: 'center', overflow: 'hidden' },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center' },
  retry: { marginTop: space.sm, borderWidth: 1, borderColor: color.error, borderRadius: radius.sm },
  sheet: { position: 'absolute', bottom: 0, width: '100%', height: '75%', backgroundColor: color.surface3,
    borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg },
  handle: { width: 32, height: 4, borderRadius: 2, alignSelf: 'center', marginTop: space.sm,
    backgroundColor: color.border },
});
