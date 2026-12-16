import { useState } from 'react';
import { Keyboard, Platform, ScrollView, Text, TextInput, View } from 'react-native';
import Icon from '@expo/vector-icons/MaterialCommunityIcons';
import { startActivityAsync } from 'expo-intent-launcher';
import { usePrefs, type Prefs } from '../../state/prefs.tsx';
import { useLibrary } from '../../state/library.tsx';
import { feedback, styles } from '../components/Controls.tsx';
import { EmptyState, PrimaryButton, SecondaryButton } from '../components/EmptyState.tsx';
import { GroupTitle, SettingRow } from '../components/SettingRow.tsx';
import { SegmentedControl } from '../components/SegmentedControl.tsx';
import { Slider } from '../components/Slider.tsx';
import { LoadingRows } from '../components/TrackList.tsx';
import { color, space, type } from '../theme.ts';
import { ImportStatus } from './Library.tsx';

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

function TokenField({ yandex = false, focus }: { yandex?: boolean; focus?: boolean }) {
  const { prefs, update, yandexToken, saveYandex } = usePrefs();
  const { importLikes, importingLikes } = useLibrary();
  const token = yandex ? yandexToken : prefs.soundcloudToken;
  const [draft, setDraft] = useState(token);
  const [failed, setFailed] = useState(false);
  const label = yandex ? 'Токен Яндекс.Музыки' : 'Токен SoundCloud';
  const dirty = draft.trim() !== token;
  async function save() {
    Keyboard.dismiss();
    setFailed(false);
    try {
      if (yandex) await saveYandex(draft);
      else update({ soundcloudToken: draft.trim() });
      feedback();
    } catch {
      setFailed(true);
    }
  }
  return (
    <View style={styles.inset}>
      <Text style={[type.label, { marginVertical: space.sm }]}>{label}</Text>
      <TextInput style={[styles.input, styles.inset, type.body, { color: color.text }]}
        autoFocus={focus} accessibilityLabel={label} autoCorrect={false} autoCapitalize="none"
        secureTextEntry placeholder="OAuth-токен" placeholderTextColor={color.textSecondary}
        value={draft} onChangeText={setDraft} onSubmitEditing={save} />
      <Text style={[type.caption, { marginTop: space.sm }]}>Токен хранится только на устройстве.</Text>
      <SecondaryButton label="Сохранить токен" disabled={!dirty} onPress={save} />
      {failed && <Text style={styles.error}>Не удалось сохранить токен</Text>}
      {!yandex && <>
        <PrimaryButton label="Импортировать лайки" onPress={() => importLikes(token)}
          disabled={!token || dirty || importingLikes} />
        <ImportStatus />
      </>}
    </View>
  );
}

export function Settings({ focusToken }: { focusToken: boolean }) {
  const { loaded, error, reload } = usePrefs();
  const { importFiles } = useLibrary();
  if (!loaded) return <LoadingRows />;
  if (error) return <EmptyState icon="alert-circle" title={error} actionLabel="Повторить" onAction={reload} />;
  return (
    <ScrollView keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets
      contentContainerStyle={{ paddingBottom: space.xxl }}>
      <Playback />
      <Equalizer />
      <GroupTitle>Лайки SoundCloud</GroupTitle>
      <TokenField focus={focusToken} />
      <GroupTitle>Файлы</GroupTitle>
      <SettingRow icon="folder-plus" title="Импортировать файлы" onPress={importFiles}
        description="Выберите свои файлы MP3 или AAC."
        trailing={<Icon name="chevron-right" size={24} color={color.textSecondary} />} />
      <View style={styles.inset}><ImportStatus files /></View>
      <GroupTitle>Яндекс.Музыка</GroupTitle>
      <TokenField yandex />
    </ScrollView>
  );
}
