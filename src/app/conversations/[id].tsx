import { FlashList } from '@shopify/flash-list';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import type { Client } from '../../client/types';
import type { Conversation, Said } from '../../logic/conversation';
import { clock, day } from '../../logic/when';
import { Back, Problem, Screen, T, usePalette } from '../../ui/kit';
import { useWhileOpen } from '../../ui/live';
import { useApp } from '../../ui/state';

function Message({ said }: { said: Said }) {
  const palette = usePalette();
  const mine = said.from === 'you';
  return (
    <View style={{ paddingHorizontal: 20, paddingTop: 16, gap: 4 }}>
      {said.tools > 0 && (
        <T type="label" tone="subtle">
          Used {said.tools === 1 ? '1 tool' : `${said.tools} tools`}
        </T>
      )}
      <View
        style={
          mine
            ? {
                alignSelf: 'flex-end',
                maxWidth: '84%',
                backgroundColor: palette.surface2,
                borderRadius: 22,
                borderBottomRightRadius: 8,
                paddingHorizontal: 16,
                paddingVertical: 10,
              }
            : { paddingRight: 24 }
        }
      >
        {/* Plain text, as in chat: never a link, never a button. */}
        <T selectable accessibilityLabel={`${mine ? 'You' : 'Vivianne'}: ${said.text}`}>
          {said.text}
        </T>
      </View>
    </View>
  );
}

export default function OneConversation() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { client, signedIn } = useApp();
  const [now] = useState(Date.now);
  const [loaded, setLoaded] = useState<{ from: Client; open: Conversation & { said: Said[] } } | null>(null);
  // What an earlier sign-in loaded is not this one's.
  const open = loaded?.from === client ? loaded.open : null;
  const [problem, setProblem] = useState('');

  const load = useCallback(async () => {
    try {
      setLoaded({ from: client, open: await client.conversation(id) });
      setProblem('');
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'This conversation could not be opened.');
    }
  }, [client, id]);
  useWhileOpen(load);

  if (!signedIn) return <Redirect href="/sign-in" />;
  return (
    <Screen>
      <Back title={open?.title || 'Conversation'} />
      {!!problem && <Problem what={problem} onRetry={() => void load()} />}
      {!open && !problem && (
        <T tone="muted" style={{ paddingHorizontal: 20 }}>
          Loading…
        </T>
      )}
      {open && (
        <FlashList
          key={open.id}
          data={open.said}
          keyExtractor={(said) => said.id}
          renderItem={({ item }) => <Message said={item} />}
          initialScrollIndex={open.said.length ? open.said.length - 1 : undefined}
          contentContainerStyle={{ paddingBottom: 20 }}
          ListEmptyComponent={
            <T tone="muted" style={{ paddingHorizontal: 20 }}>
              Nothing was said in this one yet.
            </T>
          }
        />
      )}
      <T type="small" tone="subtle" style={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: 24 }}>
        {open ? `Synced ${day(open.at, now).toLowerCase()}, ${clock(open.at)}. ` : ''}Read only. Continue it on your computer.
      </T>
    </Screen>
  );
}
