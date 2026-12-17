import { useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { useLibrary } from '../../state/library.tsx';
import { historyGroup } from '../format.ts';
import { color, space, type } from '../theme.ts';
import { feedback, IconButton, styles } from '../components/Controls.tsx';
import { EmptyState, SecondaryButton } from '../components/EmptyState.tsx';
import { SegmentedControl } from '../components/SegmentedControl.tsx';
import { LoadingRows, TrackList } from '../components/TrackList.tsx';
import { LinkRow, Playlists } from '../components/YandexLinks.tsx';

const sections = [
  { value: 'likes', label: 'Лайки' },
  { value: 'playlists', label: 'Плейлисты' },
  { value: 'files', label: 'Файлы' },
  { value: 'history', label: 'История' },
] as const;
type Section = typeof sections[number]['value'];

export function LibraryError() {
  const { storageError, retryStorage } = useLibrary();
  if (!storageError) return null;
  return <EmptyState icon="alert-circle" title={storageError} actionLabel="Повторить" onAction={retryStorage} />;
}

export function ImportStatus() {
  const { filesError: error, filesMessage: message, importFiles } = useLibrary();
  if (error) return (
    <View>
      <Text style={styles.error}>{error}</Text>
      <SecondaryButton label="Повторить" onPress={importFiles} />
    </View>
  );
  if (!message) return null;
  return <Text style={[type.caption, { color: color.success, marginTop: space.sm }]}>{message}</Text>;
}

export function SyncStatus() {
  const { connected, loading, error, tracks, refresh } = useLibrary().publicLikes;
  if (!connected) return null;
  const title = 'SoundCloud';
  return (
    <View style={[styles.button, { justifyContent: 'space-between' }]}>
      <View style={{ flex: 1 }} accessibilityLiveRegion="polite">
        <Text style={type.label}>{title} · {loading ? 'Загрузка лайков…' : 'Лайков ' + tracks.length}</Text>
        {error && <Text style={styles.error}>{error}</Text>}
      </View>
      {loading ? <ActivityIndicator color={color.accentText} /> :
        <IconButton icon="refresh" label={'Обновить лайки · ' + title} onPress={refresh} />}
    </View>
  );
}

function Likes({ settings }: { settings: () => void }) {
  const { likes, publicLikes, linkedMusic } = useLibrary();
  const linked = linkedMusic.lists.filter(item => item.likes);
  const connected = publicLikes.connected || linked.length > 0;
  const syncing = publicLikes.loading || linked.some(item => item.loading);
  const failed = publicLikes.error || linked.some(item => item.error);
  const empty = connected ? <EmptyState icon="heart-outline" title="Лайков пока нет"
    text="Отметьте трек в музыкальном сервисе и обновите список."
    actionLabel="Настройки" onAction={settings} /> : <EmptyState icon="heart-outline"
    title="Лайки не подключены" text="Добавьте профиль SoundCloud или ссылку на «Мне нравится» из Яндекс Музыки."
    actionLabel="Подключить лайки" onAction={settings} />;
  const grouped = likes.length > 1 && likes[0].provider !== likes[likes.length - 1].provider;
  return <TrackList tracks={likes} header={<View>
    <View style={styles.inset}>
      {!connected && !!likes.length && <Text style={type.caption}>Треков в библиотеке · {likes.length}</Text>}
      <SyncStatus />
    </View>
    {linked.map(item => <LinkRow key={item.url} item={item} />)}
  </View>} empty={syncing || failed ? undefined : empty}
    group={grouped ? i => likes[i].provider === 'yandex' ? 'Яндекс Музыка' : 'SoundCloud' : undefined} />;
}

export function Library({ settings }: { settings: () => void }) {
  const [section, setSection] = useState<Section>('likes');
  const { history, files, loaded, importFiles, filesError, storageError } = useLibrary();
  if (!loaded) return <LoadingRows />;
  if (storageError) return <LibraryError />;
  return (
    <View style={styles.screen}>
      <View style={[styles.inset, { marginBottom: space.md }]}>
        <SegmentedControl options={[...sections]} value={section}
          onChange={value => { feedback(); setSection(value); }} />
      </View>
      <View style={{ flex: 1, display: section === 'likes' ? 'flex' : 'none' }}>
        <Likes settings={settings} />
      </View>
      {section === 'playlists' && <Playlists />}
      <View style={{ flex: 1, display: section === 'files' ? 'flex' : 'none' }}>
        <TrackList tracks={files} header={<View style={styles.inset}><ImportStatus /></View>}
          empty={filesError ? undefined : <EmptyState icon="folder-music" title="Локальных файлов нет"
            text="Добавьте свои файлы MP3 или AAC." actionLabel="Импортировать файлы" onAction={importFiles} />} />
      </View>
      <View style={{ flex: 1, display: section === 'history' ? 'flex' : 'none' }}>
        <TrackList tracks={history.map(entry => entry.track)} group={i => historyGroup(history[i].playedAt)}
          empty={<EmptyState icon="history" title="История пуста"
            text="Здесь появятся треки, которые вы послушаете." />} />
      </View>
    </View>
  );
}
