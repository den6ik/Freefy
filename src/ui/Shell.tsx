import { useEffect, useState, type ReactNode } from 'react';
import { BackHandler, Keyboard, StyleSheet, Text, View } from 'react-native';
import Icon from '@expo/vector-icons/MaterialCommunityIcons';
import Animated, {
  Easing, FadeIn, FadeOut, SlideInRight, SlideOutRight, useAnimatedStyle, useReducedMotion,
  useSharedValue, withTiming,
} from 'react-native-reanimated';
import { useSelection } from '../player/PlayerProvider.tsx';
import { usePrefs } from '../state/prefs.tsx';
import { useLibrary } from '../state/library.tsx';
import { color, motion, size, space, type } from './theme.ts';
import { IconButton, feedback, styles } from './components/Controls.tsx';
import { ScalePress } from './components/ScalePress.tsx';
import { LoadingRows } from './components/TrackList.tsx';
import { Home, GenreScreen, type Genre } from './screens/Home.tsx';
import { Library } from './screens/Library.tsx';
import { Search } from './screens/Search.tsx';
import { Settings } from './screens/Settings.tsx';
import { PlayerPanel, type PlayerView } from './screens/Player.tsx';

const tabs = [
  { title: 'Freefy', label: 'Главная', icon: 'home' },
  { title: 'Поиск', label: 'Поиск', icon: 'magnify' },
  { title: 'Библиотека', label: 'Библиотека', icon: 'music-box-multiple' },
] as const;
type Page = 'settings' | 'profile' | Genre;
type Navigation = { selected: number; select: (index: number) => void };

function TabBar({ selected, select }: Navigation) {
  const reduced = useReducedMotion();
  return (
    <View style={local.tabs}>
      {tabs.map(({ label, icon }, index) => {
        const active = selected === index;
        const tint = active ? color.accentText : color.textSecondary;
        return (
          <ScalePress flex key={label} accessibilityRole="tab" accessibilityLabel={label} selected={active}
            style={[styles.center, { height: size.tabBar }]} onPress={() => select(index)}>
            <Animated.View key={String(active)} entering={reduced ? undefined : FadeIn.duration(160)}>
              <Icon name={icon} color={tint} size={24} />
            </Animated.View>
            <Text style={[type.caption, { color: tint }]}>{label}</Text>
          </ScalePress>
        );
      })}
    </View>
  );
}

function Tab({ active, direction, children }: { active: boolean; direction: number; children: ReactNode }) {
  const reduced = useReducedMotion();
  const progress = useSharedValue(active ? 1 : 0);
  useEffect(() => {
    progress.value = active ? withTiming(1, {
      duration: reduced ? 0 : motion.tabMs, easing: Easing.bezier(0.2, 0, 0, 1),
    }) : 0;
  }, [active, reduced, progress]);
  const appear = useAnimatedStyle(() => ({
    opacity: progress.value, transform: [{ translateX: (1 - progress.value) * direction * 8 }],
  }));
  return (
    <Animated.View style={[styles.screen, { display: active ? 'flex' : 'none' }, appear]}>
      {children}
    </Animated.View>
  );
}

function Push({ page, back }: { page: Page; back: () => void }) {
  const reduced = useReducedMotion();
  const enter = SlideInRight.duration(motion.pushInMs).easing(Easing.bezier(0.05, 0.7, 0.1, 1));
  const exit = SlideOutRight.duration(motion.pushOutMs).easing(Easing.bezier(0.3, 0, 0.8, 0.15));
  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.screen]}
      entering={reduced ? FadeIn.duration(120) : enter} exiting={reduced ? FadeOut.duration(120) : exit}>
      <View style={[styles.toolbar, { justifyContent: 'flex-start', gap: space.sm }]}>
        <IconButton label="Назад" icon="arrow-left" onPress={back} />
        <Text style={type.title}>{typeof page === 'string' ? 'Настройки' : page[0]}</Text>
      </View>
      {typeof page === 'string' ? <Settings focusProfile={page === 'profile'} /> : <GenreScreen genre={page} />}
      <MiniSpace />
    </Animated.View>
  );
}

function Roots({ push, hidden }: { push: (page: Page) => void; hidden: boolean }) {
  const [selected, setSelected] = useState(0);
  const [direction, setDirection] = useState(1);
  function select(index: number) {
    if (index === selected) return;
    Keyboard.dismiss();
    feedback();
    setDirection(index > selected ? 1 : -1);
    setSelected(index);
  }
  return (
    <View style={styles.screen} aria-hidden={hidden}>
      <View style={[styles.toolbar, { paddingLeft: space.lg, marginBottom: space.md }]}>
        <Text style={type.display} numberOfLines={1}>{tabs[selected].title}</Text>
        <IconButton icon="cog" label="Настройки" onPress={() => push('settings')} />
      </View>
      <Tab active={selected === 0} direction={direction}>
        <Home openGenre={push} settings={() => push('profile')} />
      </Tab>
      <Tab active={selected === 1} direction={direction}><Search /></Tab>
      <Tab active={selected === 2} direction={direction}><Library settings={() => push('profile')} /></Tab>
      <MiniSpace />
      <TabBar selected={selected} select={select} />
    </View>
  );
}

function MiniSpace() {
  const { current } = useSelection();
  return current ? <View style={{ height: size.miniPlayer + space.lg }} /> : null;
}

export function Shell() {
  const { loaded } = usePrefs();
  const library = useLibrary();
  const [frame, setFrame] = useState({ width: 0, height: 0 });
  const [page, setPage] = useState<Page>();
  const [player, show] = useState<PlayerView>('mini');
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (player === 'queue') show('full');
      else if (player === 'full') show('mini');
      else if (page) setPage(undefined);
      else return false;
      return true;
    });
    return () => sub.remove();
  }, [player, page]);

  if (!loaded || !library.loaded) return <LoadingRows />;
  return (
    <View style={styles.screen} onLayout={({ nativeEvent }) => setFrame(nativeEvent.layout)}>
      <View style={styles.screen} aria-hidden={player !== 'mini'}>
        <Roots hidden={!!page} push={route => { Keyboard.dismiss(); setPage(route); }} />
        {page && <Push page={page} back={() => setPage(undefined)} />}
      </View>
      {!!frame.height && <PlayerPanel {...frame} view={player} show={show}
        bottom={page ? space.sm : size.tabBar + space.sm} />}
    </View>
  );
}

const local = StyleSheet.create({
  tabs: { flexDirection: 'row', height: size.tabBar, backgroundColor: color.surface,
    borderTopColor: color.border, borderTopWidth: StyleSheet.hairlineWidth },
});
