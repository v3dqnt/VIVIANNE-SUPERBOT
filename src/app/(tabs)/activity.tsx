import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import type { ActivityItem, BotStatus } from '../../client/types';
import { day } from '../../logic/when';
import { Icon, type IconName } from '../../ui/Icon';
import { ago, Problem, Screen, T, Title, type Tone, usePalette } from '../../ui/kit';
import { useApp } from '../../ui/state';

const LOOK: Record<ActivityItem['state'], { word: string; tone: Tone; icon: IconName }> = {
  running: { word: 'Running', tone: 'ink', icon: 'eye' },
  done: { word: 'Done', tone: 'success', icon: 'done' },
  waiting: { word: 'Waiting for you', tone: 'warning', icon: 'inbox' },
  failed: { word: 'Failed', tone: 'danger', icon: 'failed' },
};

function Today({ status }: { status: BotStatus }) {
  const palette = usePalette();
  const { steps } = status;
  const part = steps ? Math.min(1, steps.used / Math.max(1, steps.cap)) : 0;
  return (
    <View style={{ paddingHorizontal: 20, paddingBottom: 12, gap: 10 }}>
      <T type="heading">
        {status.name} is {status.paused ? 'paused' : 'on'}
      </T>
      {steps && (
        <>
      <View style={{ height: 6, borderRadius: 3, backgroundColor: palette.surface2, overflow: 'hidden' }}>
        <View style={{ height: 6, borderRadius: 3, width: `${part * 100}%`, backgroundColor: part < 0.9 ? palette.ink : palette.warning }} />
      </View>
      <T type="small" tone="muted">
        {steps.used} of {steps.cap} steps used today
      </T>
        </>
      )}
    </View>
  );
}

function Row({ item, heading }: { item: ActivityItem; heading: string | null }) {
  const palette = usePalette();
  const { word, tone, icon } = LOOK[item.state];
  const leads = item.state === 'waiting';
  return (
    <View>
      {heading && (
        <T type="heading" style={{ paddingHorizontal: 20, paddingTop: 24, paddingBottom: 4 }}>
          {heading}
        </T>
      )}
      <Pressable
        accessible
        accessibilityRole={leads ? 'button' : undefined}
        disabled={!leads}
        onPress={() => router.navigate('/approvals')}
        style={({ pressed }) => ({
          flexDirection: 'row',
          gap: 16,
          paddingHorizontal: 20,
          paddingVertical: 14,
          backgroundColor: pressed ? palette.surface1 : 'transparent',
        })}
      >
        <View style={{ paddingTop: 1 }}>
          <Icon name={icon} size={22} color={palette[tone]} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <T type="strong" numberOfLines={2}>
            {item.title}
          </T>
          <T type="small" tone="muted">
            {item.detail}
          </T>
          <T type="small" tone={tone}>
            {word}, {ago(item.at)}
          </T>
        </View>
        {leads && (
          <View style={{ alignSelf: 'center' }}>
            <Icon name="next" size={20} color={palette.subtle} />
          </View>
        )}
      </Pressable>
    </View>
  );
}

export default function Activity() {
  const { activity, refresh } = useApp();
  const { data, failed } = activity;
  const [now] = useState(Date.now);
  const items = data?.items ?? [];
  return (
    <Screen>
      <Title area="activity">Activity</Title>
      {failed && <Problem what="Could not load what your bot has been doing." onRetry={() => void refresh()} />}
      {data && (
        <FlashList
          data={items}
          keyExtractor={(item) => item.id}
          ListHeaderComponent={<Today status={data.status} />}
          ListEmptyComponent={
            <T tone="muted" style={{ paddingHorizontal: 20, paddingTop: 12 }}>
              Nothing yet. What your bot does will be listed here.
            </T>
          }
          contentContainerStyle={{ paddingBottom: 24 }}
          renderItem={({ item, index }) => {
            const label = day(item.at, now);
            const before = items[index - 1];
            return <Row item={item} heading={before && day(before.at, now) === label ? null : label} />;
          }}
        />
      )}
    </Screen>
  );
}
