import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { searchAll, type ProviderId, type SearchResult, type Track } from './src/providers/index.ts';
import { loadYandexToken, saveYandexToken } from './src/settings.ts';
import { usePlayer } from './src/player/usePlayer.ts';

const PROVIDERS: { id: ProviderId; label: string }[] = [
  { id: 'soundcloud', label: 'SoundCloud' },
  { id: 'yandex', label: 'Яндекс' },
];

type Row = { key: string; track?: Track; header?: string; note?: string };

export default function App() {
  const [screen, setScreen] = useState<'search' | 'settings'>('search');
  const [query, setQuery] = useState('');
  const [enabled, setEnabled] = useState<ProviderId[]>(['soundcloud', 'yandex']);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [token, setToken] = useState('');
  const { current, playing, error, play, toggle } = usePlayer();

  useEffect(() => {
    loadYandexToken().then((saved) => saved && setToken(saved));
  }, []);

  const runSearch = useCallback(async () => {
    if (!query.trim()) return;
    setLoading(true);
    setResults(await searchAll(query.trim(), enabled));
    setLoading(false);
  }, [enabled, query]);

  const rows: Row[] = results.flatMap((group) => {
    const label = PROVIDERS.find((p) => p.id === group.provider)?.label ?? group.provider;
    const head: Row = { key: `${group.provider}-head`, header: label };
    if (group.error) {
      return [head, { key: `${group.provider}-err`, note: group.error }];
    }
    if (!group.tracks.length) {
      return [head, { key: `${group.provider}-empty`, note: 'ничего не найдено' }];
    }
    return [head, ...group.tracks.map((track) => ({ key: `${group.provider}-${track.id}`, track }))];
  });

  if (screen === 'settings') {
    return (
      <View style={styles.root}>
        <StatusBar style="light" />
        <Text style={styles.title}>Настройки</Text>
        <Text style={styles.hint}>
          Токен Яндекс.Музыки. Получить можно на music.yandex.ru (developer tools → cookies →{' '}
          <Text style={styles.code}>Session_id</Text> или OAuth). Хранится только на устройстве.
        </Text>
        <TextInput
          style={styles.input}
          value={token}
          onChangeText={setToken}
          placeholder="OAuth-токен Яндекса"
          placeholderTextColor="#666"
          autoCapitalize="none"
          autoCorrect={false}
          secureTextEntry
        />
        <Pressable
          style={styles.primary}
          onPress={async () => {
            await saveYandexToken(token);
            setScreen('search');
          }}
        >
          <Text style={styles.primaryText}>Сохранить</Text>
        </Pressable>
        <Pressable style={styles.secondary} onPress={() => setScreen('search')}>
          <Text style={styles.secondaryText}>Назад</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <View style={styles.topRow}>
        <Text style={styles.title}>Freefy</Text>
        <Pressable onPress={() => setScreen('settings')}>
          <Text style={styles.link}>Настройки</Text>
        </Pressable>
      </View>

      <View style={styles.chips}>
        {PROVIDERS.map((p) => {
          const on = enabled.includes(p.id);
          return (
            <Pressable
              key={p.id}
              style={[styles.chip, on && styles.chipOn]}
              onPress={() =>
                setEnabled((prev) =>
                  prev.includes(p.id) ? prev.filter((id) => id !== p.id) : [...prev, p.id],
                )
              }
            >
              <Text style={[styles.chipText, on && styles.chipTextOn]}>{p.label}</Text>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.searchRow}>
        <TextInput
          style={[styles.input, styles.searchInput]}
          value={query}
          onChangeText={setQuery}
          onSubmitEditing={runSearch}
          placeholder="Трек, исполнитель…"
          placeholderTextColor="#666"
          returnKeyType="search"
        />
        <Pressable style={styles.primary} onPress={runSearch}>
          <Text style={styles.primaryText}>Искать</Text>
        </Pressable>
      </View>

      {loading && <ActivityIndicator style={styles.loader} color="#fff" />}

      <FlatList
        data={rows}
        keyExtractor={(row) => row.key}
        ListEmptyComponent={<Text style={styles.hint}>Введите запрос, чтобы начать.</Text>}
        renderItem={({ item }) => {
          if (item.header) return <Text style={styles.section}>{item.header}</Text>;
          if (item.note) return <Text style={styles.hint}>{item.note}</Text>;
          const track = item.track!;
          const active = current?.provider === track.provider && current.id === track.id;
          return (
            <Pressable style={styles.row} onPress={() => play(track)}>
              <View style={styles.rowText}>
                <Text style={[styles.trackTitle, active && styles.active]} numberOfLines={1}>
                  {track.title}
                </Text>
                <Text style={styles.trackArtist} numberOfLines={1}>
                  {track.artist}
                </Text>
              </View>
              <Pressable hitSlop={8} onPress={() => Linking.openURL(track.url)}>
                <Text style={styles.link}>↗</Text>
              </Pressable>
            </Pressable>
          );
        }}
      />

      {error && <Text style={styles.error}>{error}</Text>}

      {current && (
        <View style={styles.bar}>
          <Pressable style={styles.playButton} onPress={toggle}>
            <Text style={styles.playIcon}>{playing ? '❚❚' : '▶'}</Text>
          </Pressable>
          <View style={styles.rowText}>
            <Text style={styles.trackTitle} numberOfLines={1}>
              {current.title}
            </Text>
            <Text style={styles.trackArtist} numberOfLines={1}>
              {current.artist}
            </Text>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0B0B0F', paddingHorizontal: 16, paddingTop: 56, paddingBottom: 24 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { color: '#fff', fontSize: 28, fontWeight: '700' },
  link: { color: '#8ab4ff', fontSize: 15 },
  hint: { color: '#8a8a95', fontSize: 13, lineHeight: 19, marginTop: 8, marginBottom: 8 },
  code: { color: '#cfcfd6' },
  chips: { flexDirection: 'row', gap: 8, marginTop: 12 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 18, backgroundColor: '#1A1A22' },
  chipOn: { backgroundColor: '#3A4DFF' },
  chipText: { color: '#9a9aa5', fontSize: 14 },
  chipTextOn: { color: '#fff' },
  searchRow: { flexDirection: 'row', gap: 8, marginTop: 12, alignItems: 'center' },
  searchInput: { flex: 1, marginTop: 0 },
  input: {
    backgroundColor: '#15151C',
    color: '#fff',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginTop: 8,
  },
  primary: { backgroundColor: '#3A4DFF', borderRadius: 12, paddingHorizontal: 16, paddingVertical: 12 },
  primaryText: { color: '#fff', fontWeight: '600' },
  secondary: { paddingVertical: 14 },
  secondaryText: { color: '#8ab4ff' },
  loader: { marginTop: 16 },
  section: { color: '#6f6f7a', fontSize: 12, textTransform: 'uppercase', marginTop: 18, marginBottom: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  rowText: { flex: 1 },
  trackTitle: { color: '#fff', fontSize: 15 },
  active: { color: '#8ab4ff' },
  trackArtist: { color: '#8a8a95', fontSize: 13, marginTop: 2 },
  error: { color: '#ff6b6b', fontSize: 13, marginTop: 8 },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#15151C',
    borderRadius: 14,
    padding: 10,
    marginTop: 12,
  },
  playButton: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#3A4DFF', alignItems: 'center', justifyContent: 'center' },
  playIcon: { color: '#fff', fontSize: 14 },
});
