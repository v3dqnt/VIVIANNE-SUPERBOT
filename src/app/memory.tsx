import { FlashList } from '@shopify/flash-list';
import { Redirect } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import type { Fact, Known, Part } from '../core/memory';
import { blame, DID } from '../logic/history';
import { ago, Back, Button, Field, Problem, Round, Row, Screen, Section, T } from '../ui/kit';
import { useWhileOpen } from '../ui/live';
import { useApp, useWorld } from '../ui/state';

const PARTS: { part: Part; label: string; none: string }[] = [
  { part: 'life', label: 'You', none: 'Nothing yet' },
  { part: 'code', label: 'Projects', none: 'Nothing yet' },
];
const FROM: Record<string, string> = { seen: 'From your apps', learned: 'Worked out' };

/** What is known, read from the account, and the way to take it back. */
export default function Memory() {
  const { service } = useApp();
  const memory = service?.memory;
  const [part, setPart] = useState<Part>('life');
  const [known, setKnown] = useState<Partial<Record<Part, Known>>>({});
  const [query, setQuery] = useState('');
  const [problem, setProblem] = useState('');
  const [sure, setSure] = useState(false);
  const history = useWorld((w) => w.history);

  const load = useCallback(async () => {
    if (!memory) return;
    try {
      const facts = await memory.known(part);
      setKnown((was) => ({ ...was, [part]: facts }));
      setProblem('');
    } catch (error) {
      setProblem((error as { status?: number }).status === 404 ? 'Memory is not available right now. What you say is kept on this phone.' : 'Your memory could not be loaded.');
    }
  }, [memory, part]);
  useWhileOpen(load);

  async function forget(fact: Fact) {
    setKnown((was) => ({ ...was, [part]: was[part] && { count: was[part].count - 1, facts: was[part].facts.filter((f) => f !== fact) } }));
    const done = await memory!.write(part, [fact.id, ...(fact.same ?? [])].map((id) => ({ do: 'forget', args: { id } }))).catch(() => null);
    if (!done) setProblem('Kept on this phone, and forgotten once your account can be reached.');
  }

  if (!memory) return <Redirect href="/sign-in" />;
  const here = known[part];
  const words = query.trim().toLowerCase().split(/\s+/);
  const facts = here?.facts.filter((f) => words.every((w) => `${f.about} ${f.text}`.toLowerCase().includes(w)));
  const { none } = PARTS.find((p) => p.part === part)!;
  // Each change made from this phone, newest first, with what they said that made it.
  const changes = part === 'life' ? blame(history, { about: query }) : [];
  return (
    <Screen>
      <Back title="Memory" />
      <View style={{ paddingHorizontal: 20, paddingBottom: 12, gap: 12 }}>
        <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: 8 }}>
          {PARTS.map((p) => (
            <Button key={p.part} label={p.label} kind={p.part === part ? 'primary' : 'secondary'} style={{ flex: 1 }} onPress={() => setPart(p.part)} />
          ))}
        </View>
        <Field accessibilityLabel="Search memory" placeholder="Search" value={query} onChangeText={setQuery} autoCorrect={false} />
      </View>
      {!!problem && <Problem what={problem} onRetry={() => void load()} />}
      {!here && !problem && (
        <T tone="muted" style={{ paddingHorizontal: 20 }}>
          Loading…
        </T>
      )}
      {facts && (
        <FlashList
          data={facts}
          keyExtractor={(f) => f.id}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: 32 }}
          ListEmptyComponent={
            <T tone="muted" style={{ paddingHorizontal: 20 }}>
              {query.trim() ? 'No match' : none}
            </T>
          }
          renderItem={({ item }) => (
            <Row
              title={item.text}
              detail={[FROM[item.source] ?? '', item.began ? ago(item.began) : '', item.ended ? 'no longer so' : ''].filter(Boolean).join(', ')}
              action={<Round label={`Forget: ${item.text}`} icon="close" onPress={() => void forget(item)} />}
            />
          )}
          ListFooterComponent={
            <>
              {changes.length > 0 && (
                <View style={{ paddingTop: 20, paddingHorizontal: 12 }}>
                  <Section title="History">
                    {changes.map((c) => (
                      <Row key={c.id} title={`${DID[c.kind]}: ${c.text}`} detail={[c.why ? `You said "${c.why}"` : '', ago(c.at)].filter(Boolean).join(', ')} />
                    ))}
                  </Section>
                </View>
              )}
              {here && here.count > 0 ? (
                <View style={{ padding: 20, gap: 12 }}>
                  {here.count > here.facts.length && (
                    <T type="small" tone="subtle">
                      The newest {here.facts.length} of {here.count}.
                    </T>
                  )}
                  {sure ? (
                    <View style={{ flexDirection: 'row', gap: 10 }}>
                      <Button label="Keep it" style={{ flex: 1 }} onPress={() => setSure(false)} />
                      <Button
                        label="Forget it all"
                        kind="danger"
                        style={{ flex: 1 }}
                        onPress={() => {
                          setSure(false);
                          void memory.erase(part).then(load, () => setProblem('It could not be erased. Try again.'));
                        }}
                      />
                    </View>
                  ) : (
                    <Button label="Forget everything…" onPress={() => setSure(true)} />
                  )}
                </View>
              ) : null}
            </>
          }
        />
      )}
    </Screen>
  );
}
