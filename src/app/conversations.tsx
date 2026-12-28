import { Shards } from '../ui/Shards';
import { usePalette } from '../ui/kit';
import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { View } from 'react-native';

import { clock, day } from '../logic/when';
import { Back, Section, type Hue, Field, Round, Row, Screen, T } from '../ui/kit';
import { useWhileOpen } from '../ui/live';
import { useApp, useWorld } from '../ui/state';

type Item = { hue?: Hue; id: string; title: string; at: number; bot?: string };

/** One direct message thread per bot. Older conversations stay on disk and in the account. */
export default function Conversations() {
  const palette = usePalette();
  const { bot, person } = useApp();
  const bots = useWorld((w) => w.keptBots);
  const threads = useWorld((w) => w.threads);
  const listed = useWorld((w) => w.listed);
  const [adding, setAdding] = useState(false);
  const primeHue = useWorld((w) => w.primeStyle?.hue);
  const prime = useWorld((w) => w.primeThread);
  const [query, setQuery] = useState('');
  const [problem, setProblem] = useState('');
  const [pulling, setPulling] = useState(false);
  const [opening, setOpening] = useState('');
  const [now, setNow] = useState(Date.now);

  const signedIn = !!person;
  // The same function until the account changes: a new one each time would look again each time.
  const look = useCallback(async () => {
    setNow(Date.now());
    if (!signedIn) return;
    await bot.sync().then(
      () => setProblem(''),
      () => setProblem('Your account could not be reached. Showing this phone only.'),
    );
  }, [bot, signedIn]);
  useWhileOpen(look);

  const items = useMemo(() => {
    const dates = new Map(listed.map((l) => [l.id, l.at]));
    for (const t of threads) if (t.messages.length) dates.set(t.id, Math.max(t.at, dates.get(t.id) ?? 0));
    const words = query.trim().toLowerCase();
    const list: Item[] = [
      { id: 'prime', title: 'Prime', hue: primeHue ?? 'work', at: dates.get(prime ?? '') ?? 0 },
      ...bots.map((b) => ({ id: 'bot:' + b.id, title: b.name, bot: b.name, hue: b.hue, at: dates.get(b.thread ?? '') ?? 0 })),
    ];
    return list.filter((i) => i.title.toLowerCase().includes(words)).sort((a, b) => b.at - a.at);
  }, [threads, listed, query, bots, prime, primeHue]);

  async function open(id: string, name?: string) {
    if (opening) return;
    setOpening(id);
    try {
      await bot.chatBot(name);
      router.dismissTo('/');
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'This conversation could not be opened.');
    } finally {
      setOpening('');
    }
  }

  return (
    <Screen>
      <Back title="Inbox">
        <Round label="Create or import a bot" icon="plus" onPress={() => setAdding(!adding)} />
      </Back>
      <View style={{ paddingHorizontal: 20, paddingBottom: 8, gap: 8 }}>
        {adding && <Section title="Bots">
          <Row title="Create a bot" onPress={() => router.push({ pathname: '/share-bot', params: { create: 'yes' } })} />
          <Row title="Import a bot" onPress={() => router.push({ pathname: '/share-bot', params: { create: 'import' } })} />
          <Row title="Manage bots" onPress={() => router.push('/share-bot')} />
        </Section>}
        {!bots.length && !adding && <T tone="muted" type="small">Start with Prime. Tap + to create a specialist or import a bot.</T>}
        {!!bots.length && <Field accessibilityLabel="Search bots"   placeholder="Search bots"  value={query} onChangeText={setQuery} autoCorrect={false} />}
        {!!problem && (
          <T type="small" tone="warning" accessibilityLiveRegion="polite">
            {problem}
          </T>
        )}
      </View>
      <FlashList
        data={items}
        extraData={`${opening}${now}`}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        refreshing={pulling}
        onRefresh={() => {
          setPulling(true);
          void look().finally(() => setPulling(false));
        }}
        contentContainerStyle={{ paddingBottom: 32 }}
        renderItem={({ item }) => (
          <Row mark={<Shards state="resting" size={36} color={palette[item.hue ?? 'work']} />} title={item.title}
            detail={opening === item.id ? 'Opening…' : item.at ? day(item.at, now) + ', ' + clock(item.at) : 'Start chatting'}
            onPress={() => void open(item.id, item.bot)} />
        )}
        ListEmptyComponent={<T tone="muted" style={{ paddingHorizontal: 20 }}>No matching bots</T>}
      />
    </Screen>
  );
}
