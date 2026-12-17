import { useState } from 'react';
import { Keyboard, Platform, ScrollView, Text, TextInput, View } from 'react-native';
import Icon from '@expo/vector-icons/MaterialCommunityIcons';
import { startActivityAsync } from 'expo-intent-launcher';
import { usePrefs, type Prefs } from '../../state/prefs.tsx';
import { useLibrary } from '../../state/library.tsx';
import { profileLink } from '../../providers/soundcloud.ts';
import { feedback, styles } from '../components/Controls.tsx';
import { EmptyState, PrimaryButton, SecondaryButton } from '../components/EmptyState.tsx';
import { GroupTitle, SettingRow } from '../components/SettingRow.tsx';
import { SegmentedControl } from '../components/SegmentedControl.tsx';
import { Slider } from '../components/Slider.tsx';
import { LoadingRows } from '../components/TrackList.tsx';
import { color, space, type } from '../theme.ts';
import { YandexLinks } from '../components/YandexLinks.tsx';
import { ImportStatus, LibraryError, SyncStatus } from './Library.tsx';

function Playback() {
  const { prefs, update } = usePrefs();
  const change = (patch: Partial<Prefs>) => { feedback(); update(patch); };
  return (
    <View>
      <GroupTitle>Воспроизведение</GroupTitle>
      <SettingRow icon="waveform" title="Качество звука" divider={false}
        description="Эконом — до 96 кбит/с, меньше трафика. Высокое — лучше качество, больше расход." />
      <View style={styles.inset}>
        <SegmentedControl value={prefs.quality} onChange={quality => change({ quality })}
          options={[{ value: 'economy', label: 'Эконом' }, { value: 'high', label: 'Высокое' }]} />
      </View>
      <SettingRow icon="playlist-play" title="Режим воспроизведения" divider={false}
        description="Как очередь переходит к следующему треку." />
      <View style={[styles.inset, { gap: space.lg }]}>
        <SegmentedControl value={prefs.mode} onChange={mode => change({ mode })}
          options={[{ value: 'sequential', label: 'По порядку' }, { value: 'shuffle', label: 'Перемешать' }]} />
        <View>
          <Slider label="Кроссфейд" max={12} value={prefs.crossfadeSec}
            onChange={crossfadeSec => change({ crossfadeSec })} />
          <Text style={type.caption}>В конце трека громкость плавно снижается, а следующий трек начинает играть.</Text>
        </View>
      </View>
    </View>
  );
}

function Equalizer() {
  const [unavailable, setUnavailable] = useState(false);
  if (Platform.OS !== 'android') return null;
  async function open() {
    setUnavailable(false);
    try {
      await startActivityAsync('android.media.action.DISPLAY_AUDIO_EFFECT_CONTROL_PANEL', {
        extra: { 'android.media.extra.AUDIO_SESSION': 0, 'android.media.extra.CONTENT_TYPE': 0 },
      });
    } catch {
      setUnavailable(true);
    }
  }
  return (
    <View>
      <GroupTitle>Звук</GroupTitle>
      <SettingRow icon="equalizer" title="Системный эквалайзер" onPress={open}
        description="Откроется системная панель звуковых эффектов Android."
        trailing={<Icon name="chevron-right" size={24} color={color.textSecondary} />} />
      {unavailable && <Text style={[styles.error, styles.inset]}>На устройстве нет панели эффектов.</Text>}
    </View>
  );
}

function SoundCloudProfile({ focus }: { focus: boolean }) {
  const { prefs, update } = usePrefs();
  const [draft, setDraft] = useState(prefs.soundcloudProfile);
  const [invalid, setInvalid] = useState(false);
  const empty = !draft.trim();
  const unchanged = draft.trim() === prefs.soundcloudProfile;
  function save() {
    try {
      const link = empty ? '' : profileLink(draft);
      Keyboard.dismiss();
      update({ soundcloudProfile: link });
      setDraft(link);
      feedback();
    } catch {
      setInvalid(true);
    }
  }
  return (
    <View style={styles.inset}>
      <Text style={[type.label, { marginVertical: space.sm }]}>Ссылка на профиль SoundCloud</Text>
      <TextInput autoFocus={focus} style={[styles.input, styles.inset, type.body, { color: color.text }]}
        accessibilityLabel="Ссылка на профиль SoundCloud" placeholder="https://soundcloud.com/имя"
        placeholderTextColor={color.textSecondary} keyboardType="url" autoCapitalize="none" autoCorrect={false}
        value={draft} onChangeText={value => { setDraft(value); setInvalid(false); }} onSubmitEditing={save} />
      {invalid && <Text style={styles.error}>Укажите ссылку на профиль или его страницу Likes.</Text>}
      <Text style={[type.caption, { marginTop: space.sm }]}>
        В SoundCloud откройте профиль → Поделиться → Скопировать ссылку. Публичные лайки доступны бесплатно без токена.
      </Text>
      {unchanged && prefs.soundcloudProfile ?
        <SecondaryButton label="Отключить профиль" onPress={() => {
          setDraft('');
          update({ soundcloudProfile: '' });
        }} /> :
        <PrimaryButton label={empty && prefs.soundcloudProfile ? 'Отключить профиль' : 'Подключить профиль'}
          disabled={unchanged} onPress={save} />}
      <SyncStatus />
    </View>
  );
}

export function Settings({ focusProfile }: { focusProfile: boolean }) {
  const { loaded, error, reload } = usePrefs();
  const { importFiles, storageError } = useLibrary();
  if (!loaded) return <LoadingRows />;
  if (error) return <EmptyState icon="alert-circle" title={error} actionLabel="Повторить" onAction={reload} />;
  return (
    <ScrollView keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets
      contentContainerStyle={{ paddingBottom: space.xxl }}>
      <Playback />
      <Equalizer />
      <GroupTitle>Лайки SoundCloud</GroupTitle>
      <SoundCloudProfile focus={focusProfile} />
      <YandexLinks />
      <GroupTitle>Файлы</GroupTitle>
      {storageError ? <LibraryError /> : <SettingRow icon="folder-plus" title="Импортировать файлы" onPress={importFiles}
        description="Выберите свои файлы MP3 или AAC."
        trailing={<Icon name="chevron-right" size={24} color={color.textSecondary} />} />}
      {!storageError && <View style={styles.inset}><ImportStatus /></View>}
    </ScrollView>
  );
}
