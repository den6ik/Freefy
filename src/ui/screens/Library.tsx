import { useState } from 'react';
import { ActivityIndicator, Text, TextInput, View } from 'react-native';
import { useLibrary } from '../../state/library.tsx';
import { historyGroup } from '../format.ts';
import { color, space, type } from '../theme.ts';
import { feedback, IconButton, styles } from '../components/Controls.tsx';
import { EmptyState, SecondaryButton } from '../components/EmptyState.tsx';
import { SegmentedControl } from '../components/SegmentedControl.tsx';
import { LoadingRows, TrackList } from '../components/TrackList.tsx';
import { Playlists } from '../components/YandexLinks.tsx';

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
  const { filesError: error, filesMessage: message } = useLibrary();
  if (error) return (
    <View>
      <Text style={styles.error}>{error}</Text>
    </View>
  );
  if (!message) return null;
  return <Text style={[type.caption, { color: color.success, marginTop: space.sm }]}>{message}</Text>;
}

export function SyncStatus() {
  const { connected, loading, error, tracks, refresh } = useLibrary().publicLikes;
  if (!connected) return null;
  return <LikesStatus title="SoundCloud" count={tracks.length} loading={loading} error={error} refresh={refresh} />;
}

function LikesStatus({ title, count, loading, error, refresh }: {
  title: string; count: number; loading: boolean; error?: string; refresh: () => void;
}) {
  return (
    <View style={[styles.button, { justifyContent: 'space-between' }]}>
      <View style={{ flex: 1 }} accessibilityLiveRegion="polite">
        <Text style={type.label}>{title} · {count}{loading ? ' · Обновление…' : ''}</Text>
        {error && <Text style={styles.error}>{error}</Text>}
      </View>
      {loading ? <ActivityIndicator color={color.accentText} /> :
        <IconButton icon="refresh" label={'Обновить · ' + title} onPress={refresh} />}
    </View>
  );
}

function Likes({ settings }: { settings: () => void }) {
  const { likes, publicLikes, linkedMusic } = useLibrary();
  const linked = linkedMusic.lists.filter(item => item.likes);
  const connected = publicLikes.connected || linked.length > 0;
  const syncing = publicLikes.loading || linked.some(item => item.loading);
  const skipped = linked.reduce((sum, item) => sum + (item.list?.skipped ?? 0), 0);
  const error = [
    publicLikes.error && 'SoundCloud · ' + publicLikes.error,
    ...linked.map(item => item.error && 'Яндекс Музыка · ' + item.error),
  ].filter(Boolean).join('\n');
  function refresh() {
    if (publicLikes.connected) publicLikes.refresh();
    for (const item of linked) void linkedMusic.refresh(item.url);
  }
  const empty = connected ? <EmptyState icon="heart-outline" title={skipped ? 'Нет доступных записей' : 'Лайков пока нет'}
    text={skipped ? 'Попробуйте обновить список позже.' : 'Отметьте трек в музыкальном сервисе и обновите список.'}
    actionLabel="Настройки" onAction={settings} /> : <EmptyState icon="heart-outline"
    title="Лайки не подключены" text="Добавьте профиль SoundCloud или ссылку на «Мне нравится» из Яндекс Музыки."
    actionLabel="Подключить лайки" onAction={settings} />;
  return <TrackList tracks={likes} header={<View style={styles.inset}>
    {connected ? <LikesStatus title="Лайки" count={likes.length} loading={syncing} error={error} refresh={refresh} />
      : !!likes.length && <Text style={type.caption}>Лайки · {likes.length}</Text>}
    {skipped > 0 && <Text style={type.caption}>Пропущено при импорте · {skipped}</Text>}
  </View>} empty={syncing || error ? undefined : empty} />;
}

function OfflineFiles() {
  const [url, setUrl] = useState('');
  const { files, download, downloading, importFiles } = useLibrary();
  const save = () => { if (url.trim()) void download(url); };
  return <TrackList tracks={files} header={<View style={[styles.inset, { gap: space.sm }]}>
    <Text style={type.titleSmall}>Слушать офлайн</Text>
    <TextInput value={url} onChangeText={setUrl} style={[styles.input, type.body, { color: color.text }]}
      accessibilityLabel="Ссылка на аудиофайл" placeholder="https://…/track.mp3" autoCapitalize="none"
      placeholderTextColor={color.textSecondary} autoCorrect={false} keyboardType="url" onSubmitEditing={save} />
    {downloading ? <ActivityIndicator color={color.accentText} /> :
      !!url.trim() && <SecondaryButton label="Скачать по ссылке" onPress={save} />}
    <SecondaryButton label="Импортировать файлы" onPress={importFiles} />
    <ImportStatus />
  </View>} empty={<EmptyState icon="folder-music" title="Локальных файлов нет"
    text="Добавьте файл с устройства или прямую ссылку на разрешённый для скачивания оригинал." />} />;
}

export function Library({ settings }: { settings: () => void }) {
  const [section, setSection] = useState<Section>('likes');
  const { history, loaded, storageError } = useLibrary();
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
      {section === 'files' && <OfflineFiles />}
      {section === 'history' &&
        <TrackList tracks={history.map(entry => entry.track)} group={i => historyGroup(history[i].playedAt)}
          empty={<EmptyState icon="history" title="История пуста"
            text="Здесь появятся треки, которые вы послушаете." />} />}
    </View>
  );
}
