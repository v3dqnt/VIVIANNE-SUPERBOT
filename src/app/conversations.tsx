import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { View } from 'react-native';

import { clock, day } from '../logic/when';
import { Back, Button, Field, Round, Row, Screen, T } from '../ui/kit';
import { useWhileOpen } from '../ui/live';
import { useApp, useWorld } from '../ui/state';

type Item = { id: string; title: string; at: number; here: boolean; bot?: string };

/** Every conversation of the account, from this phone and from computers. The recent ones open without a connection. */
export default function Conversations() {
  const { bot, person } = useApp();
  const bots = useWorld((w) => w.keptBots);
  const threads = useWorld((w) => w.threads);
  const listed = useWorld((w) => w.listed);
  const [adding, setAdding] = useState(false);
  const [prime, setPrime] = useState(false);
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
      () => setProblem('Your account could not be reached. Showing this phone only.'),
    );
  }, [bot, signedIn]);
  useWhileOpen(look);

  const items = useMemo(() => {
    const all = new Map<string, Item>(listed.map((l) => [l.id, { ...l, here: false }]));
    for (const t of threads) if (t.messages.length || all.has(t.id)) all.set(t.id, { id: t.id, title: t.title, at: Math.max(t.at, all.get(t.id)?.at ?? 0), here: true });
    for (const b of bots) {
      const previous = b.thread ? all.get(b.thread) : undefined;
      if (b.thread) all.delete(b.thread);
      const id = 'bot:' + b.id;
      all.set(id, { id, bot: b.name, title: b.name, at: previous?.at ?? 0, here: true });
    }
    const chats = [...all.values()].filter((i) => !i.bot);
    const latest = chats.reduce((at, i) => Math.max(at, i.at), 0);
    const words = query.trim().toLowerCase();
    const list: Item[] = prime ? chats : [
      { id: 'prime', title: 'Prime', here: true, at: latest },
      ...[...all.values()].filter((i) => i.bot || words),
    ];
    return list.filter((i) => i.title.toLowerCase().includes(words)).sort((a, b) => b.at - a.at);
  }, [threads, listed, query, bots, prime]);

  async function open(id: string, name?: string) {
    if (id === 'prime') { setPrime(true); setQuery(''); return; }
    setOpening(id);
    try {
      if (name) await bot.chatBot(name);
      else {
        await bot.open(id);
        bot.unwearBot();
      }
      router.dismissTo('/');
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'This conversation could not be opened.');
    } finally {
      setOpening('');
    }
  }

  return (
    <Screen>
      <Back title={prime ? 'Prime · Direct messages' : 'Inbox'}>
        <Round label="Create or import a bot" icon="plus" onPress={() => setAdding(!adding)} />
      </Back>
      <View style={{ paddingHorizontal: 20, paddingBottom: 8, gap: 8 }}>
        {adding && <>
          <Button label="Create a bot" onPress={() => router.push({ pathname: '/share-bot', params: { create: 'yes' } })} />
          <Button label="Import a bot" onPress={() => router.push({ pathname: '/share-bot', params: { create: 'import' } })} />
          <Button label="Manage bots" onPress={() => router.push('/share-bot')} />
        </>}
        {prime && <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button label="Inbox" style={{ flex: 1 }} onPress={() => { setPrime(false); setQuery(''); }} />
          <Button label="New Prime chat" style={{ flex: 1 }} onPress={() => { bot.newChat(); router.dismissTo('/'); }} />
        </View>}
        <Field accessibilityLabel="Search conversations"  placeholder="Search bots and chats"  value={query} onChangeText={setQuery} autoCorrect={false} />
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
              icon={item.bot || item.id === 'prime' ? 'user' : 'chat'}
              title={item.title || 'Something I asked you'}
              detail={item.id === 'prime' ? (item.at ? 'Direct messages · ' + day(item.at, now) + ', ' + clock(item.at) : 'Direct messages') : opening === item.id ? 'Opening…' : !item.at ? 'Bot · Start chatting' : `${item.bot ? 'Bot · ' : ''}${day(item.at, now)}, ${clock(item.at)}`}
              onPress={() => void open(item.id, item.bot)}
              action={item.bot || item.id === 'prime' ? undefined : <Round label={`Delete ${item.title || 'this conversation'}`} icon="close" fill="transparent" onPress={() => setSure(item.id)} />}
            />
          )
        }
        ListEmptyComponent={
          <View style={{ paddingHorizontal: 20, gap: 8 }}>
            <T type="heading">{query.trim() ? 'None by that name' : 'No direct messages yet'}</T>
            {!query.trim() && (
              <>
                <T tone="muted">To see those from your computer, run there:</T>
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
