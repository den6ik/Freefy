import { useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, Text, TextInput, View } from 'react-native';
import { searchAll, type SearchResult } from '../../providers/index.ts';
import { IconButton, styles } from '../components/Controls.tsx';
import { EmptyState } from '../components/EmptyState.tsx';
import { LoadingRows, TrackList } from '../components/TrackList.tsx';
import { color, space, type } from '../theme.ts';

function useSearch() {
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

  async function search() {
    if (!query.trim()) return;
    Keyboard.dismiss();
    const id = ++request.current;
    setLoading(true);
    const groups = await searchAll(query.trim(), ['soundcloud']);
    if (id !== request.current) return;
    setResults(groups);
    setLoading(false);
  }

  return { query, results, loading, change, search };
}

function SearchState({ state }: { state: ReturnType<typeof useSearch> }) {
  if (state.loading) return <LoadingRows />;
  if (!state.results.length) return (
    <EmptyState icon="magnify" title="Найдите треки на SoundCloud"
      text="Введите название трека или исполнителя в строку поиска." />
  );
  if (state.results.some(group => group.error?.includes('client_id'))) return (
    <EmptyState icon="cloud-alert" title="SoundCloud недоступен. Попробуйте позже."
      actionLabel="Повторить" onAction={() => state.search()} />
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
      </View>
      <TrackList tracks={tracks} empty={<SearchState state={state} />} />
    </View>
  );
}
