import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useState } from 'react';
import { type GestureResponderEvent, View } from 'react-native';

import { length } from '../../logic/when';
import { Icon } from '../Icon';
import { Round, T, usePalette } from '../kit';

export function Sound({ uri }: { uri: string }) {
  const palette = usePalette();
  const player = useAudioPlayer(uri);
  const { playing, currentTime, duration } = useAudioPlayerStatus(player);
  const [wide, setWide] = useState(1);
  const total = Math.max(0.1, duration || 0);
  const to = (seconds: number) => void player.seekTo(Math.max(0, Math.min(total, seconds)));
  const touch = (e: GestureResponderEvent) => to((e.nativeEvent.locationX / wide) * total);
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32, paddingBottom: 80, gap: 28 }}>
      <Icon name="music" size={72} color={palette.subtle} />
      <View style={{ alignSelf: 'stretch', gap: 4 }}>
        <View
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel="Where it plays"
          accessibilityValue={{ text: `${length(currentTime * 1000)} of ${length(total * 1000)}` }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={({ nativeEvent }) => to(currentTime + (nativeEvent.actionName === 'increment' ? 10 : -10))}
          onLayout={(e) => setWide(e.nativeEvent.layout.width)}
          onStartShouldSetResponder={() => true}
          onMoveShouldSetResponder={() => true}
          onResponderGrant={touch}
          onResponderMove={touch}
          style={{ height: 48, justifyContent: 'center' }}
        >
          <View pointerEvents="none" style={{ height: 6, borderRadius: 3, backgroundColor: palette.surface3, overflow: 'hidden' }}>
            <View style={{ width: `${Math.min(100, (currentTime / total) * 100)}%`, height: 6, backgroundColor: palette.ink }} />
          </View>
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <T type="small" tone="muted" style={{ fontVariant: ['tabular-nums'] }}>
            {length(currentTime * 1000)}
          </T>
          <T type="small" tone="muted" style={{ fontVariant: ['tabular-nums'] }}>
            {length(total * 1000)}
          </T>
        </View>
      </View>
      <Round
        label={playing ? 'Pause' : 'Play'}
        icon={playing ? 'pause' : 'play'}
        size={72}
        fill={palette.ink}
        color={palette.canvas}
        onPress={() => {
          if (playing) return player.pause();
          if (currentTime >= total - 0.15) to(0);
          player.play();
        }}
      />
    </View>
  );
}

export function Video({ uri }: { uri: string }) {
  const player = useVideoPlayer(uri);
  return <VideoView player={player} contentFit="contain" nativeControls style={{ flex: 1 }} />;
}
