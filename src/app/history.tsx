import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { blame, BY_HAND, type Commit, DID, taken } from '../logic/history';
import { ago, Back, Field, Round, Row, Screen, T } from '../ui/kit';
import { useApp, useWorld } from '../ui/state';

const ICON = { remember: 'memory', forget: 'close', answer: 'check' } as const;

/** Every change to memory made from this phone, newest first, with what they said that made it. A fact can be taken back. */
export default function History() {
  const { bot } = useApp();
  const history = useWorld((w) => w.history);
  const threads = useWorld((w) => w.threads);
  const [query, setQuery] = useState('');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState('');
  const all = useMemo(() => (query.trim() ? blame(history, { about: query }) : [...history].reverse()), [history, query]);
  const gone = useMemo(() => taken(history), [history]);

  async function takeBack(c: Commit) {
    setBusy(c.id);
    try {
      const done = await bot.forget('life', { id: c.fact!, about: c.about, text: c.text });
      setProblem(done === 'later' ? 'Kept on this phone, and forgotten once your account can be reached.' : '');
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'It could not be taken back. Try again.');
    } finally {
      setBusy('');
    }
  }
  const open = (thread: string) => void bot.open(thread).then(() => router.dismissTo('/'), () => setProblem('That conversation is not on this phone any more.'));

  return (
    <Screen>
      <Back title="History" />
      <View style={{ paddingHorizontal: 20, paddingBottom: 12, gap: 8 }}>
        <Field accessibilityLabel="Search the history" placeholder="Who or what" value={query} onChangeText={setQuery} autoCorrect={false} />
        {!!problem && (
          <T type="small" tone="warning" accessibilityLiveRegion="polite">
            {problem}
          </T>
        )}
      </View>
      <FlashList
        data={all}
        extraData={`${busy}${gone.size}`}
        keyExtractor={(c) => c.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: 32 }}
        ListEmptyComponent={
          <T tone="muted" style={{ paddingHorizontal: 20 }}>
            {query.trim() ? 'No change matches.' : 'Nothing changed yet. Tell it something in the chat, like “My sister Priya lives in Pune”, and it shows here with what you said. Ask “why do you think that?” to hear it back.'}
          </T>
        }
        renderItem={({ item: c }) => {
          const back = c.kind === 'remember' && c.fact && !gone.has(c.fact);
          const known = !!c.thread && threads.some((t) => t.id === c.thread);
          return (
            <Row
              icon={ICON[c.kind]}
              title={`${DID[c.kind]}: ${c.text}`}
              detail={[c.why === BY_HAND ? BY_HAND : c.why ? `You said “${c.why}”` : '', ago(c.at)].filter(Boolean).join(', ')}
              onPress={known ? () => open(c.thread) : undefined}
              action={back ? <Round label={`Take back: ${c.text}`} icon="close" disabled={busy === c.id} onPress={() => void takeBack(c)} /> : undefined}
            />
          );
        }}
        ListFooterComponent={
          history.length ? (
            <T type="small" tone="subtle" style={{ padding: 20 }}>
              Only what was changed from this phone is here. Other devices keep their own.
            </T>
          ) : null
        }
      />
    </Screen>
  );
}
