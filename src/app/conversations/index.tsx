import { FlashList } from '@shopify/flash-list';
import { Redirect, router } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';

import type { Client } from '../../client/types';
import type { Conversation } from '../../logic/conversation';
import { clock, day } from '../../logic/when';
import { Icon } from '../../ui/Icon';
import { Back, Problem, Screen, T, usePalette } from '../../ui/kit';
import { useWhileOpen } from '../../ui/live';
import { useApp } from '../../ui/state';

function Row({ item, now }: { item: Conversation; now: number }) {
  const palette = usePalette();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push({ pathname: '/conversations/[id]', params: { id: item.id } })}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        minHeight: 64,
        paddingHorizontal: 20,
        paddingVertical: 12,
        backgroundColor: pressed ? palette.surface1 : 'transparent',
      })}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <T type="strong" numberOfLines={2}>
          {item.title || 'Untitled'}
        </T>
        <T type="small" tone="muted">
          {day(item.at, now)}, {clock(item.at)}
        </T>
      </View>
      <Icon name="next" size={20} color={palette.subtle} />
    </Pressable>
  );
}

export default function Conversations() {
  const { client, signedIn } = useApp();
  const [loaded, setLoaded] = useState<{ from: Client; list: Conversation[] } | null>(null);
  const [failed, setFailed] = useState(false);
  // What an earlier sign-in loaded is not this one's.
  const list = loaded?.from === client ? loaded.list : null;
  const [pulling, setPulling] = useState(false);
  const [now, setNow] = useState(Date.now);

  const load = useCallback(async () => {
    try {
      setLoaded({ from: client, list: await client.conversations() });
      setFailed(false);
      setNow(Date.now());
    } catch {
      setFailed(true);
    }
  }, [client]);
  useWhileOpen(load);

  if (!signedIn) return <Redirect href="/sign-in" />;
  return (
    <Screen>
      <Back title="From your computer" />
      {failed && <Problem what={list ? 'Could not check for newer ones.' : 'Could not load your conversations.'} onRetry={() => void load()} />}
      {!list && !failed && (
        <T tone="muted" style={{ paddingHorizontal: 20 }}>
          Loading…
        </T>
      )}
      {list && (
        <FlashList
          data={list}
          extraData={now}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => <Row item={item} now={now} />}
          refreshing={pulling}
          onRefresh={() => {
            setPulling(true);
            void load().finally(() => setPulling(false));
          }}
          contentContainerStyle={{ paddingBottom: 32 }}
          ListEmptyComponent={
            <View style={{ paddingHorizontal: 20, gap: 8 }}>
              <T type="heading">Nothing synced yet</T>
              <T tone="muted">On your computer, sign in to Vivianne with this account and run this in a terminal:</T>
              <T type="code" selectable>
                viv sync on
              </T>
              <T tone="muted">New conversations then appear here a few seconds after each reply.</T>
            </View>
          }
        />
      )}
    </Screen>
  );
}
