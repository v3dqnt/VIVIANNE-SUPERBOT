import { FlashList } from '@shopify/flash-list';
import { Redirect } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import type { Fact, Known, Part } from '../core/memory';
import { ago, Back, Button, Field, Problem, Round, Row, Screen, T } from '../ui/kit';
import { useWhileOpen } from '../ui/live';
import { useApp } from '../ui/state';

const PARTS: { part: Part; label: string; none: string }[] = [
  { part: 'life', label: 'About you', none: 'Nothing yet. Tell me about you and the people around you, and it is remembered.' },
  { part: 'code', label: 'Your projects', none: 'Nothing yet. What your coding agents learn about your projects will be here.' },
];
const FROM: Record<string, string> = { said: 'You told me', seen: 'I saw it in your apps', learned: 'I worked it out' };

/** What is known, read from the account, and the way to take it back. */
export default function Memory() {
  const { service } = useApp();
  const memory = service?.memory;
  const [part, setPart] = useState<Part>('life');
  const [known, setKnown] = useState<Partial<Record<Part, Known>>>({});
  const [query, setQuery] = useState('');
  const [problem, setProblem] = useState('');
  const [sure, setSure] = useState(false);

  const load = useCallback(async () => {
    if (!memory) return;
    try {
      const facts = await memory.known(part);
      setKnown((was) => ({ ...was, [part]: facts }));
      setProblem('');
    } catch (error) {
      setProblem((error as { status?: number }).status === 404 ? 'Your account does not keep memory yet. What you say is kept on this phone until it does.' : 'What I know could not be loaded.');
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
  return (
    <Screen>
      <Back title="What I know" />
      <View style={{ paddingHorizontal: 20, paddingBottom: 12, gap: 12 }}>
        <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: 8 }}>
          {PARTS.map((p) => (
            <Button key={p.part} label={p.label} kind={p.part === part ? 'primary' : 'secondary'} style={{ flex: 1 }} onPress={() => setPart(p.part)} />
          ))}
        </View>
        <Field accessibilityLabel="Search what I know" placeholder="Search" value={query} onChangeText={setQuery} autoCorrect={false} />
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
              {query.trim() ? 'Nothing on that among the newest.' : none}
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
            here && here.count > 0 ? (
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
                  <Button label="Forget everything here…" onPress={() => setSure(true)} />
                )}
              </View>
            ) : null
          }
        />
      )}
    </Screen>
  );
}
