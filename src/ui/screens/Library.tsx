import { useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { useLibrary } from '../../state/library.tsx';
import { usePrefs } from '../../state/prefs.tsx';
import { historyGroup } from '../format.ts';
import { color, space, type } from '../theme.ts';
import { feedback, styles } from '../components/Controls.tsx';
import { EmptyState, SecondaryButton } from '../components/EmptyState.tsx';
import { SegmentedControl } from '../components/SegmentedControl.tsx';
import { LoadingRows, TrackList } from '../components/TrackList.tsx';

const sections = [
  { value: 'likes', label: 'Лайки' },
  { value: 'files', label: 'Файлы' },
  { value: 'history', label: 'История' },
] as const;
type Section = typeof sections[number]['value'];

export function ImportStatus({ files = false }: { files?: boolean }) {
  const library = useLibrary();
  const { prefs } = usePrefs();
  const error = files ? library.filesError : library.likesError;
  const message = files ? library.filesMessage : library.likesMessage;
  if (!files && library.importingLikes) return (
    <View style={[styles.button, { alignSelf: 'flex-start' }]}>
      <ActivityIndicator color={color.accentText} />
      <Text style={type.caption}>Импортируем лайки…</Text>
    </View>
  );
  if (error) return (
    <View>
      <Text style={styles.error}>{error}</Text>
      {(files || !!prefs.soundcloudToken) && <SecondaryButton label="Повторить"
        onPress={files ? library.importFiles : () => library.importLikes(prefs.soundcloudToken)} />}
    </View>
  );
  if (!message) return null;
  return <Text style={[type.caption, { color: color.success, marginTop: space.sm }]}>{message}</Text>;
}

function Likes({ settings }: { settings: () => void }) {
  const { likes, importingLikes, likesError, importLikes } = useLibrary();
  const { prefs: { soundcloudToken } } = usePrefs();
  const empty = <EmptyState icon="heart-outline"
    title={soundcloudToken ? 'Лайков пока нет' : 'Лайки не импортированы'}
    text={soundcloudToken ? undefined : 'Добавьте токен SoundCloud в настройках, чтобы импортировать лайки.'}
    actionLabel="Импортировать лайки"
    onAction={soundcloudToken ? () => importLikes(soundcloudToken) : settings} />;
  return <TrackList tracks={likes} header={<View style={styles.inset}>
    {!!likes.length && <Text style={type.caption}>Треков в библиотеке · {likes.length}</Text>}
    <ImportStatus />
  </View>} empty={importingLikes || (likesError && soundcloudToken) ? undefined : empty} />;
}

export function Library({ settings }: { settings: () => void }) {
  const [section, setSection] = useState<Section>('likes');
  const { history, files, loaded, importFiles, filesError } = useLibrary();
  if (!loaded) return <LoadingRows />;
  return (
    <View style={styles.screen}>
      <View style={[styles.inset, { marginBottom: space.md }]}>
        <SegmentedControl options={[...sections]} value={section}
          onChange={value => { feedback(); setSection(value); }} />
      </View>
      <View style={{ flex: 1, display: section === 'likes' ? 'flex' : 'none' }}>
        <Likes settings={settings} />
      </View>
      <View style={{ flex: 1, display: section === 'files' ? 'flex' : 'none' }}>
        <TrackList tracks={files} header={<View style={styles.inset}><ImportStatus files /></View>}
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
