import { HistoryList } from '../ui/HistoryList';
import { FlashList } from '@shopify/flash-list';
import { Redirect, router } from 'expo-router';
import { workHistory } from '../core/finds';
import { useCallback, useMemo, useState } from 'react';
import { View } from 'react-native';

import type { Fact, Known, Part } from '../core/memory';
import type { WhatIf } from '../logic/history';
import { ago, Back, Button, Field, Problem, Round, Row, Screen, Section, T } from '../ui/kit';
import { useWhileOpen } from '../ui/live';
import { useApp, useWorld } from '../ui/state';

const PARTS: { part: Part; label: string; none: string }[] = [
  { part: 'life', label: 'You', none: 'Nothing yet. Tell it something about you in the chat, like “My sister Priya lives in Pune”.' },
  { part: 'code', label: 'Work memory', none: 'No saved work facts yet.' },
];
const FROM: Record<string, string> = { seen: 'From your apps', learned: 'Worked out' };

/** One what-if: open its conversation, keep it, or let it go. */
function Trying({ w }: { w: WhatIf }) {
  const { bot } = useApp();
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState('');
  const end = (keep: boolean) => {
    setBusy(true);
    void bot.endWhatIf(w.id, keep).then(setSaid, (e: unknown) => setSaid(e instanceof Error ? e.message : 'It did not work. Try again.')).finally(() => setBusy(false));
  };
  const tried = w.guesses.length === 1 ? '1 thing tried out' : `${w.guesses.length} things tried out`;
  return (
    <View>
      <Row icon="chat" title={w.name} detail={`${tried}, only in its conversation. ${ago(w.at)}`} onPress={() => void bot.open(w.thread).then(() => router.dismissTo('/'), () => setSaid('Its conversation is not on this phone any more.'))} />
      {w.guesses.slice(-3).map((g) => (
        <T key={g.id} type="small" tone="muted" style={{ paddingHorizontal: 58, paddingBottom: 6 }}>
          {g.text}
        </T>
      ))}
      <View style={{ flexDirection: 'row', gap: 10, paddingHorizontal: 20, paddingBottom: 14, paddingTop: 4 }}>
        <Button label="Let it go" disabled={busy} style={{ flex: 1 }} onPress={() => end(false)} />
        <Button label="Keep it" kind="primary" disabled={busy || !w.guesses.length} style={{ flex: 1 }} onPress={() => end(true)} />
      </View>
      {!!said && (
        <T type="small" tone="muted" accessibilityLiveRegion="polite" style={{ paddingHorizontal: 20, paddingBottom: 14 }}>
          {said}
        </T>
      )}
    </View>
  );
}

/** What is known, read from the account, and the way to take it back. What-ifs and the history are here too. */
export default function Memory() {
  const { service, bot } = useApp();
  const memory = service?.memory;
  const [part, setPart] = useState<Part>('life');
  const [known, setKnown] = useState<Partial<Record<Part, Known>>>({});
  const [query, setQuery] = useState('');
  const [problem, setProblem] = useState('');
  const [sure, setSure] = useState(false);
  const works = useWorld((w) => w.works);
  const threads = useWorld((w) => w.threads);
  const jobs = useMemo(() => part === 'code' ? workHistory({ works, threads }).filter((j) =>
    query.toLowerCase().trim().split(/\s+/).every((word) => j.search.includes(word))) : [], [works, threads, part, query]);
  const [history, showHistory] = useState(false);
  const whatIfs = useWorld((w) => w.whatIfs);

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
    const done = await bot.forget(part, fact).catch(() => null);
    if (done !== 'done') setProblem('Kept on this phone, and forgotten once your account can be reached.');
  }

  if (!memory) return <Redirect href="/sign-in" />;
  const here = known[part];
  const words = query.trim().toLowerCase().split(/\s+/);
  const facts = here?.facts.filter((f) => words.every((w) => `${f.about} ${f.text}`.toLowerCase().includes(w)));
  const { none } = PARTS.find((p) => p.part === part)!;
  return (
    <Screen>
      <Back title="Shared memory" />
      <View style={{ paddingHorizontal: 20, paddingBottom: 12, gap: 12 }}>
        <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: 8 }}>
          {PARTS.map((p) => (
            <Button key={p.part} label={p.label} kind={!history && p.part === part ? 'primary' : 'secondary'} style={{ flex: 1 }} onPress={() => { showHistory(false); setSure(false); setPart(p.part); }} />
          ))}
          <Button label="History" kind={history ? 'primary' : 'secondary'} onPress={() => { setSure(false); showHistory(true); }} />
        </View>
        {!history && <Field accessibilityLabel="Search memory" placeholder="Search" value={query} onChangeText={setQuery} autoCorrect={false} />}
      </View>
      {history ? <HistoryList /> : <>
      {!!problem && <Problem what={problem} onRetry={() => void load()} />}
      {!here && !problem && (
        <T tone="muted" style={{ paddingHorizontal: 20 }}>
          Loading…
        </T>
      )}
      {(facts || jobs.length > 0) && (
        <FlashList
          data={facts ?? []}
          extraData={whatIfs}
          keyExtractor={(f) => f.id}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: 32 }}
          ListHeaderComponent={
            part === 'life' ? (
              <View style={{ paddingHorizontal: 12, paddingBottom: 16, gap: 16 }}>
                {!!whatIfs.length && (
                  <Section title="What-ifs">
                    {whatIfs.map((w) => (
                      <Trying key={w.id} w={w} />
                    ))}
                  </Section>
                )}
              </View>
            ) : jobs.length ? (
              <View style={{ paddingHorizontal: 12, paddingBottom: 16 }}>
                <Section title="Delegated jobs">
                  {jobs.map(({ work, detail }) => (
                    <Row key={work.id} icon="devices" title={work.title} detail={detail.slice(0, 140)} value={ago(work.at)}
                      onPress={() => router.push({ pathname: '/live', params: { id: work.id } })} />
                  ))}
                </Section>
              </View>
            ) : null
          }
          ListEmptyComponent={jobs.length || !facts ? null :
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
                      label="Forget facts"
                      kind="danger"
                      style={{ flex: 1 }}
                      onPress={() => {
                        setSure(false);
                        void bot.erase(part).then(load, () => setProblem('It could not be erased. Try again.'));
                      }}
                    />
                  </View>
                ) : (
                  <Button label="Forget saved facts…" onPress={() => setSure(true)} />
                )}
              </View>
            ) : null
          }
        />
      )}
      </>}
    </Screen>
  );
}
