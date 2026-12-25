import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { View } from 'react-native';

import { clock, day } from '../logic/when';
import { Back, Button, Field, Round, Row, Screen, T } from '../ui/kit';
import { useWhileOpen } from '../ui/live';
import { useApp, useWorld } from '../ui/state';

type Item = { id: string; title: string; at: number; here: boolean };

/** Every conversation of the account, from this phone and from computers. The recent ones open without a connection. */
export default function Conversations() {
  const { bot, person } = useApp();
  const threads = useWorld((w) => w.threads);
  const listed = useWorld((w) => w.listed);
  const [query, setQuery] = useState('');
  const [problem, setProblem] = useState('');
  const [pulling, setPulling] = useState(false);
  const [opening, setOpening] = useState('');
  const [sure, setSure] = useState('');
  const [now, setNow] = useState(Date.now);

  const signedIn = !!person;
  // The same function until the account changes: a new one each time would look again each time.
  const look = useCallback(async () => {
    setNow(Date.now());
    if (!signedIn) return;
    await bot.sync().then(
      () => setProblem(''),
      () => setProblem('Your account could not be reached. These are the ones on this phone.'),
    );
  }, [bot, signedIn]);
  useWhileOpen(look);

  const items = useMemo(() => {
    const all = new Map<string, Item>(listed.map((l) => [l.id, { ...l, here: false }]));
    for (const t of threads) if (t.messages.length || all.has(t.id)) all.set(t.id, { id: t.id, title: t.title, at: Math.max(t.at, all.get(t.id)?.at ?? 0), here: true });
    const words = query.trim().toLowerCase();
    return [...all.values()].filter((i) => i.title.toLowerCase().includes(words)).sort((a, b) => b.at - a.at);
  }, [threads, listed, query]);

  async function open(id: string) {
    setOpening(id);
    try {
      await bot.open(id);
      router.dismissTo('/');
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'This conversation could not be opened.');
    } finally {
      setOpening('');
    }
  }

  return (
    <Screen>
      <Back title="Conversations" />
      <View style={{ paddingHorizontal: 20, paddingBottom: 8, gap: 8 }}>
        <Field accessibilityLabel="Search conversations" placeholder="Search" value={query} onChangeText={setQuery} autoCorrect={false} />
        {!!problem && (
          <T type="small" tone="warning" accessibilityLiveRegion="polite">
            {problem}
          </T>
        )}
      </View>
      <FlashList
        data={items}
        extraData={`${opening}${sure}${now}`}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        refreshing={pulling}
        onRefresh={() => {
          setPulling(true);
          void look().finally(() => setPulling(false));
        }}
        contentContainerStyle={{ paddingBottom: 32 }}
        renderItem={({ item }) =>
          sure === item.id ? (
            <View style={{ flexDirection: 'row', gap: 10, paddingHorizontal: 20, paddingVertical: 10 }}>
              <Button label="Keep" style={{ flex: 1 }} onPress={() => setSure('')} />
              <Button
                label={person ? 'Delete everywhere' : 'Delete'}
                kind="danger"
                style={{ flex: 1 }}
                onPress={() => {
                  setSure('');
                  void bot.remove(item.id).catch(() => setProblem('It could not be deleted. Try again.'));
                }}
              />
            </View>
          ) : (
            <Row
              title={item.title || 'Something I asked you'}
              detail={opening === item.id ? 'Opening…' : `${day(item.at, now)}, ${clock(item.at)}`}
              onPress={() => void open(item.id)}
              action={<Round label={`Delete ${item.title || 'this conversation'}`} icon="close" fill="transparent" onPress={() => setSure(item.id)} />}
            />
          )
        }
        ListEmptyComponent={
          <View style={{ paddingHorizontal: 20, gap: 8 }}>
            <T type="heading">{query.trim() ? 'None by that name' : 'Nothing said yet'}</T>
            {!query.trim() && (
              <>
                <T tone="muted">To have those from your computer here too, sign in to Vivianne there with this account and run:</T>
                <T type="code" selectable>
                  viv sync on
                </T>
              </>
            )}
          </View>
        }
      />
    </Screen>
  );
}
