import { useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, Text, TextInput, View } from 'react-native';
import { searchAll, type SearchResult } from '../../providers/index.ts';
import { usePrefs } from '../../state/prefs.tsx';
import { IconButton, styles } from '../components/Controls.tsx';
import { EmptyState, SecondaryButton } from '../components/EmptyState.tsx';
import { SegmentedControl } from '../components/SegmentedControl.tsx';
import { LoadingRows, TrackList } from '../components/TrackList.tsx';
import { color, space, type } from '../theme.ts';

const sources = [
  { value: 'all', label: 'Все' },
  { value: 'soundcloud', label: 'SoundCloud' },
  { value: 'yandex', label: 'Яндекс' },
] as const;
type Source = typeof sources[number]['value'];

function useSearch() {
  const { yandexToken } = usePrefs();
  const [filter, setFilter] = useState<Source>('all');
  const source = yandexToken ? filter : 'soundcloud';
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const request = useRef(0);

  function change(text: string) {
    setQuery(text);
    if (text.trim()) return;
    request.current++;
    setResults([]);
    setLoading(false);
  }

  async function search(target = source) {
    if (!query.trim()) return;
    Keyboard.dismiss();
    const id = ++request.current;
    setLoading(true);
    const groups = await searchAll(query.trim(), target === 'all' ? ['soundcloud', 'yandex'] : [target]);
    if (id !== request.current) return;
    setResults(groups);
    setLoading(false);
  }

  function select(value: Source) {
    setFilter(value);
    void search(value);
  }

  return { query, results, loading, change, search, source, select, hasYandex: !!yandexToken };
}

function SearchState({ state }: { state: ReturnType<typeof useSearch> }) {
  if (state.loading) return <LoadingRows />;
  if (!state.results.length) return (
    <EmptyState icon="magnify" title={state.source === 'soundcloud' ? 'Найдите треки на SoundCloud' : 'Найдите треки'}
      text="Введите название трека или исполнителя в строку поиска." />
  );
  if (state.results.some(group => group.error)) return (
    <EmptyState icon="cloud-alert" title="Не удалось выполнить поиск"
      text="Проверьте подключение и доступность источника." actionLabel="Повторить"
      onAction={() => state.search()} />
  );
  return <EmptyState icon="music-note-off" title="Ничего не найдено"
    text="Проверьте написание или попробуйте другие слова." />;
}

export function Search() {
  const state = useSearch();
  const tracks = state.results.flatMap(group => group.tracks);
  const failed = state.results.find(group => group.error);
  const submit = () => void state.search();
  return (
    <View style={styles.screen}>
      <View style={[styles.inset, { gap: space.md, marginBottom: space.md }]}>
        <View style={[styles.input, { flexDirection: 'row', alignItems: 'center' }]}>
          <IconButton icon="magnify" label="Искать" onPress={submit} />
          <TextInput value={state.query} onChangeText={state.change} onSubmitEditing={submit}
            style={[type.body, { color: color.text, flex: 1, height: '100%' }]}
            accessibilityLabel="Поиск треков" placeholder="Трек, исполнитель…"
            placeholderTextColor={color.textSecondary} returnKeyType="search" />
          {state.loading && <ActivityIndicator color={color.accentText} />}
          {!!state.query && <IconButton icon="close" label="Очистить" onPress={() => state.change('')} />}
        </View>
        {state.hasYandex && <SegmentedControl options={[...sources]} value={state.source} onChange={state.select} />}
        {!!tracks.length && failed && <View>
          <Text style={styles.error}>{failed.provider === 'yandex' ? 'Яндекс' : 'SoundCloud'} недоступен</Text>
          <SecondaryButton label="Повторить" onPress={submit} />
        </View>}
      </View>
      <TrackList tracks={tracks} empty={<SearchState state={state} />}
        group={state.results.length > 1 ? i => tracks[i].provider === 'yandex' ? 'Яндекс' : 'SoundCloud' : undefined} />
    </View>
  );
}
