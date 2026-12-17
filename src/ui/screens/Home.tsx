import { useEffect, useRef, useState } from 'react';
import { ScrollView, RefreshControl, Text, View } from 'react-native';
import { charts, type Track } from '../../providers/index.ts';
import { suggestions } from '../../player/wave.ts';
import { usePrefs } from '../../state/prefs.tsx';
import { useLibrary } from '../../state/library.tsx';
import { useSelection } from '../../player/PlayerProvider.tsx';
import { ArtworkCard, GenreCard, SectionCarousel } from '../components/SectionCarousel.tsx';
import { EmptyState, SecondaryButton } from '../components/EmptyState.tsx';
import { LoadingRows, TrackList, trackKey, useTrackRow } from '../components/TrackList.tsx';
import { SkeletonBlock } from '../components/Skeleton.tsx';
import { WaveButton } from '../components/WaveButton.tsx';
import { openSource, styles } from '../components/Controls.tsx';
import { color, radius, size, space, type } from '../theme.ts';

const genres = [
  ['Электроника', 'electronic', '#3646A3', '#332968'],
  ['Хип-хоп', 'hiphoprap', '#9B453A', '#59234B'],
  ['Инди', 'indie', '#37746F', '#1C3C54'],
  ['Рок', 'rock', '#893152', '#341D3D'],
  ['Джаз', 'jazzblues', '#8A552A', '#482530'],
  ['Классика', 'classical', '#6D438C', '#312C65'],
  ['Лоу-фай', 'chillhop', '#35689B', '#244058'],
  ['Метал', 'metal', '#555368', '#292735'],
] as const;
export type Genre = typeof genres[number];

function useFeed(genre?: Genre) {
  const { prefs, loaded } = usePrefs();
  const { history, likes, loaded: libraryLoaded } = useLibrary();
  const latest = useRef(history);
  // Не переставляем строки под пальцем, когда выбранный трек попадает в историю.
  useEffect(() => { latest.current = history; }, [history]);
  const { waveFavorites, waveExcluded } = prefs;
  const [tracks, setTracks] = useState<Track[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!loaded || !libraryLoaded) return;
    let active = true;
    setLoading(true);
    setError(false);
    const request = genre ? charts('soundcloud:genres:' + genre[1], genre[1] + ' music') :
      suggestions({ history: latest.current.map(item => item.track), likes,
        favorites: waveFavorites, excluded: waveExcluded });
    request.then(items => {
      if (active) setTracks(items.slice(0, genre ? 20 : 8));
    }).catch(() => {
      if (active) setError(true);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [attempt, loaded, libraryLoaded, genre, likes, waveFavorites, waveExcluded]);
  return { tracks, loading, error, retry: () => setAttempt(n => n + 1) };
}

function FeedState({ feed, title }: { feed: ReturnType<typeof useFeed>; title: string }) {
  if (feed.loading) return <LoadingRows count={4} />;
  return <EmptyState icon={feed.error ? 'cloud-alert' : 'music-note-off'}
    title={feed.error ? 'Не удалось загрузить ' + title : 'Здесь пока нет треков'}
    text={feed.error ? 'Проверьте подключение к сети.' : undefined}
    actionLabel="Повторить" onAction={feed.retry} />;
}

export function GenreScreen({ genre }: { genre: Genre }) {
  const feed = useFeed(genre);
  return <TrackList tracks={feed.tracks} empty={<FeedState feed={feed} title="подборку" />} />;
}

function Recent() {
  const { history } = useLibrary();
  const { playList } = useSelection();
  if (!history.length) return null;
  const recent = history.slice(0, 12).map(entry => entry.track);
  return (
    <SectionCarousel title="Недавно игравшее">
      {recent.map((track, i) => <ArtworkCard key={trackKey(track)} track={track}
        onPress={() => track.provider === 'yandex' ? openSource(track) : playList(recent, i)} />)}
    </SectionCarousel>
  );
}

type HomeProps = { openGenre: (genre: Genre) => void; settings: () => void };

export function Home({ openGenre, settings }: HomeProps) {
  const { prefs, loaded } = usePrefs();
  const feed = useFeed();
  const row = useTrackRow(feed);
  const initial = feed.loading && !feed.tracks.length;
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: space.lg, gap: space.xxl }}
      refreshControl={<RefreshControl refreshing={feed.loading && !initial} onRefresh={feed.retry}
        tintColor={color.accentText} colors={[color.accent]} />}>
      <WaveButton />
      {loaded && !prefs.soundcloudProfile && (
        <View style={{ marginHorizontal: space.lg, padding: space.lg, borderRadius: radius.md,
          backgroundColor: color.surface }}>
          <Text style={type.body}>Подключите публичные лайки SoundCloud по ссылке на профиль. Токен не нужен.</Text>
          <SecondaryButton label="Открыть настройки" onPress={settings} />
        </View>
      )}
      <View>
        <Text style={[type.titleSmall, styles.inset, { marginBottom: space.md }]}>
          Предложенные треки
        </Text>
        {(feed.error || !feed.tracks.length) && <FeedState feed={feed} title="предложенные треки" />}
        {feed.tracks.map((item, index) => <View key={trackKey(item) + index}>{row({ item, index })}</View>)}
      </View>
      <SectionCarousel title="Подборки по жанрам" cardWidth={size.genreCard.width}>
        {initial ? genres.slice(0, 4).map(([name]) =>
          <SkeletonBlock key={name} {...size.genreCard} round={radius.md} />) :
          genres.map(genre => <GenreCard key={genre[1]} title={genre[0]} onPress={() => openGenre(genre)}
            background={'linear-gradient(135deg, ' + genre[2] + ', ' + genre[3] + ')'} />)}
      </SectionCarousel>
      <Recent />
    </ScrollView>
  );
}
