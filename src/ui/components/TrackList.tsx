import type { ReactElement } from 'react';
import { FlatList, Text, View } from 'react-native';
import { useSelection } from '../../player/PlayerProvider.tsx';
import type { Track } from '../../providers/types.ts';
import { space, type } from '../theme.ts';
import { TrackRow } from './TrackRow.tsx';
import { Appear } from './Appear.tsx';
import { SkeletonRow } from './Skeleton.tsx';
import { openSource } from './Controls.tsx';

export function LoadingRows({ count = 6 }: { count?: number }) {
  return <View>{Array.from({ length: count }, (_, i) => <SkeletonRow key={i} />)}</View>;
}

type ListProps = {
  tracks: Track[];
  header?: ReactElement;
  empty?: ReactElement;
  compact?: boolean;
  group?: (index: number) => string;
};

export function trackKey(track: Track) {
  return track.provider + ':' + track.id;
}

export function useTrackRow({ tracks, compact, group }: ListProps) {
  const { current, playList } = useSelection();
  function select(track: Track, index: number) {
    if (track.provider === 'yandex') return openSource(track);
    playList(tracks, index);
  }
  return function row({ item, index }: { item: Track; index: number }) {
    const heading = group?.(index);
    const first = heading && (!index || heading !== group?.(index - 1));
    return (
      <Appear index={index}>
        {first && <Text style={[type.caption, { margin: space.lg }]}>{heading}</Text>}
        <TrackRow track={item} playing={!!current && trackKey(current) === trackKey(item)}
          compact={compact} onPress={() => select(item, index)} />
      </Appear>
    );
  };
}

export function TrackList(props: ListProps) {
  const render = useTrackRow(props);
  return (
    <FlatList data={props.tracks} keyExtractor={(track, i) => trackKey(track) + ':' + i}
      style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, paddingBottom: space.lg }}
      keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
      ListHeaderComponent={props.header} renderItem={render}
      ListEmptyComponent={props.empty && <View style={{ flex: 1, justifyContent: 'center' }}>{props.empty}</View>} />
  );
}
