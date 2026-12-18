import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { versionPage } from '../../providers/match.ts';
import type { Track } from '../../providers/types.ts';
import { color, radius, space, type } from '../theme.ts';
import { IconButton, styles } from './Controls.tsx';
import { SecondaryButton } from './EmptyState.tsx';
import { TrackRow } from './TrackRow.tsx';

type Props = {
  track: Track;
  choose: (track: Track, signal: AbortSignal) => Promise<string | undefined>;
};

export function VersionButton(props: Props) {
  const [open, setOpen] = useState(false);
  return <>
    <IconButton showLabel icon="swap-horizontal" label="Другая версия" onPress={() => setOpen(true)} />
    {open && <Versions {...props} close={() => setOpen(false)} />}
  </>;
}

function useVersions(track: Track) {
  const [tracks, setTracks] = useState<Track[]>([]);
  const [page, setPage] = useState({ offset: 0 });
  const [next, setNext] = useState<number>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    versionPage(track, page.offset).then(result => {
      if (!active) return;
      setTracks(old => [...new Map([...old, ...result.tracks].map(t => [t.id, t])).values()]);
      setNext(result.next);
      if (result.failed) setError('Часть результатов не загрузилась.');
    }).catch(() => {
      if (active) setError('Не удалось получить версии из SoundCloud.');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [track, page]);
  const footer = loading ? <ActivityIndicator color={color.accentText} /> : <>
    {!!error && <Text style={styles.error}>{error}</Text>}
    {!!error && <SecondaryButton label="Повторить" onPress={() => setPage({ ...page })} />}
    {next !== undefined && <SecondaryButton label="Показать ещё" onPress={() => setPage({ offset: next })} />}
    {!tracks.length && !error && <Text style={type.body}>Других похожих записей не найдено.</Text>}
  </>;
  return { tracks, footer };
}

function Versions({ track, choose, close }: Props & { close: () => void }) {
  const { tracks, footer } = useVersions(track);
  const pending = useRef<AbortController | null>(null);
  const [message, setMessage] = useState('');
  useEffect(() => () => pending.current?.abort(), []);
  function dismiss() {
    pending.current?.abort();
    close();
  }
  async function select(item: Track) {
    if (pending.current) return;
    const request = new AbortController();
    pending.current = request;
    setMessage('Проверяем запись…');
    const error = await choose(item, request.signal);
    if (request.signal.aborted) return;
    pending.current = null;
    if (error) setMessage(error);
    else close();
  }
  return <Modal transparent animationType="fade" onRequestClose={dismiss}>
    <View style={local.backdrop}>
      <Pressable style={StyleSheet.absoluteFill} onPress={dismiss} accessibilityLabel="Закрыть список" />
      <View style={local.sheet}>
        <View style={styles.toolbar}>
          <Text style={[type.titleSmall, styles.inset]}>Другая версия</Text>
          <IconButton icon="close" label="Закрыть" onPress={dismiss} />
        </View>
        <View style={[styles.inset, { marginBottom: space.md }]}>
          <Text style={type.label} numberOfLines={1}>{track.title}</Text>
          <Text style={type.caption} accessibilityLiveRegion="polite">
            {message || 'Выбор заменит запись в очереди и в ваших лайках Freefy, если она там есть.'}
          </Text>
        </View>
        <FlatList data={tracks} keyExtractor={item => item.id}
          renderItem={({ item }) => <TrackRow track={item} onPress={() => select(item)} />}
          ListFooterComponent={<View style={local.footer}>{footer}</View>} />
      </View>
    </View>
  </Modal>;
}

const local = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: color.scrim, justifyContent: 'flex-end' },
  sheet: { height: '80%', backgroundColor: color.surface, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg },
  footer: { padding: space.lg, paddingBottom: space.xxl, gap: space.sm },
});
