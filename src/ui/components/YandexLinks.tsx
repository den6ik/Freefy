import { useState } from 'react';
import { Alert, Keyboard, ScrollView, Text, TextInput, View } from 'react-native';
import { ProviderError } from '../../providers/types.ts';
import { useLibrary } from '../../state/library.tsx';
import type { LinkedList } from '../../state/useYandexLinks.ts';
import { color, space, type } from '../theme.ts';
import { feedback, IconButton, styles } from './Controls.tsx';
import { PrimaryButton, SecondaryButton } from './EmptyState.tsx';
import { SettingRow } from './SettingRow.tsx';
import { TrackList } from './TrackList.tsx';

export function LinkForm() {
  const { linkedMusic } = useLibrary();
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');

  function submit() {
    try {
      linkedMusic.add(draft);
      Keyboard.dismiss();
      setDraft('');
      setError('');
      feedback();
    } catch (reason) {
      setError(reason instanceof ProviderError ? reason.message : 'Не удалось добавить ссылку.');
    }
  }

  return <View style={[styles.inset, { gap: space.sm, marginVertical: space.md }]}>
    <Text style={type.label}>Импорт из Яндекс Музыки</Text>
    <Text style={type.caption}>Откройте «Мне нравится» или плейлист → «Поделиться» → «Скопировать ссылку». Поддерживаются публичные списки. При отправке ссылки плейлист может стать публичным.</Text>
    <TextInput style={[styles.input, styles.inset, type.body, { color: color.text }]}
      accessibilityLabel="Ссылка на плейлист Яндекс Музыки" placeholder="https://music.yandex.ru/playlists/…"
      placeholderTextColor={color.textSecondary} keyboardType="url" autoCapitalize="none" autoCorrect={false}
      value={draft} onChangeText={value => { setDraft(value); setError(''); }} onSubmitEditing={submit} />
    {!!error && <Text style={styles.error} accessibilityLiveRegion="polite">{error}</Text>}
    <PrimaryButton label="Добавить по ссылке" disabled={!draft.trim()} onPress={submit} />
    <Text style={type.caption}>«Мне нравится» появится в лайках, остальные списки — в плейлистах. Если точной записи в SoundCloud нет, Freefy подберёт ближайшую по названию.</Text>
  </View>;
}

export function LinkRow({ item, open }: { item: LinkedList; open?: () => void }) {
  const { linkedMusic } = useLibrary();
  const { list, url, loading, error } = item;
  const title = list?.title || (item.likes ? 'Мне нравится' : 'Плейлист Яндекс Музыки');
  const count = list ? 'Треков ' + list.tracks.length + (list.skipped ? ' · Пропущено ' + list.skipped : '') : '';
  const status = loading ? 'Обновление…' : error || count;
  function remove() {
    Alert.alert('Убрать «' + title + '» из Freefy?', 'В Яндекс Музыке список останется.', [
      { text: 'Оставить', style: 'cancel' },
      { text: 'Убрать', style: 'destructive', onPress: () => linkedMusic.remove(url) },
    ]);
  }
  return <View style={{ flexDirection: 'row', alignItems: 'center', paddingRight: space.sm }}>
    <View style={{ flex: 1 }}>
      <SettingRow icon={item.likes ? 'heart-outline' : 'playlist-music'} title={title}
        description={status + (list ? '' : '\n' + url)} onPress={list ? open : undefined} divider={false} />
    </View>
    <IconButton icon="refresh" label={'Обновить · ' + title} disabled={loading} onPress={() => linkedMusic.refresh(url)} />
    <IconButton icon="close" label={'Убрать · ' + title} onPress={remove} />
  </View>;
}

export function YandexLinks() {
  const { linkedMusic } = useLibrary();
  return <>
    <LinkForm />
    {linkedMusic.lists.map(item => <LinkRow key={item.url} item={item} />)}
  </>;
}

export function Playlists() {
  const { linkedMusic } = useLibrary();
  const [selected, setSelected] = useState('');
  const item = linkedMusic.lists.find(entry => entry.url === selected);
  if (item?.list) {
    return <TrackList tracks={item.list.tracks} header={<View>
      <View style={styles.inset}>
        <SecondaryButton label="К плейлистам" onPress={() => setSelected('')} />
        <Text style={type.caption}>Здесь показаны найденные версии из SoundCloud. Стрелка открывает оригинал в Яндекс Музыке.</Text>
      </View>
      <LinkRow item={item} />
    </View>} />;
  }
  return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: space.xxl }}>
    <LinkForm />
    {linkedMusic.lists.map(entry => entry.likes && entry.list ?
      <Text key={entry.url} style={[type.caption, styles.inset]}>«{entry.list.title}» в разделе «Лайки» · {entry.list.tracks.length}</Text> :
      <LinkRow key={entry.url} item={entry} open={() => setSelected(entry.url)} />)}
  </ScrollView>;
}
