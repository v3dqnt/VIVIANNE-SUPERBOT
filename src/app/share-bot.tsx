import { useMemo, useState } from 'react';
import { ScrollView, Share, View } from 'react-native';

import { diffDna, dnaText, parseDna } from '../logic/dna';
import { feel } from '../ui/feel';
import { Back, Button, Field, Round, Row, Screen, Section, T, usePalette } from '../ui/kit';
import { useApp, useWorld } from '../ui/state';

/** The bot as one file to pass on, and one passed on to them, compared with this one before anything is taken in. */
export default function ShareBot() {
  const palette = usePalette();
  const { bot } = useApp();
  const watches = useWorld((w) => w.watches);
  const tools = useWorld((w) => w.tools);
  const kept = useWorld((w) => w.bots);
  // Read again when what it is made of changes.
  const mine = useMemo(() => bot.dna(), [bot, watches, tools]); // eslint-disable-line react-hooks/exhaustive-deps
  const text = useMemo(() => dnaText(mine), [mine]);
  const [pasted, setPasted] = useState('');
  const [name, setName] = useState('');
  const [done, setDone] = useState('');
  const read = useMemo(() => (pasted.trim() ? parseDna(pasted.trim()) : null), [pasted]);
  const changes = read?.ok ? diffDna(mine, read.dna) : [];

  function take(watch: boolean) {
    if (!read?.ok) return;
    feel('tap');
    const got = bot.takeDna(read.dna, name, { keep: true, watch });
    setDone(`Kept as ${got.name}.${watch ? ` ${got.watching} ${got.watching === 1 ? 'watch' : 'watches'} added.` : ''}${got.left.length ? ` Left out, since they could change things or reach the web: ${got.left.join('; ')}.` : ''}`);
    setPasted('');
    setName('');
  }

  return (
    <Screen>
      <Back title="Share a bot" />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 32, gap: 28 }}>
        <Section title="Share this bot">
          <View style={{ padding: 20, gap: 12 }}>
            <T type="small" tone="muted">
              One file with how it speaks, its tools, its limits and what it watches, with the words of each watch. Nothing from your memory, conversations or keys. On Android the share sheet also reaches Nearby Share.
            </T>
            <View style={{ maxHeight: 220, borderRadius: 16, backgroundColor: palette.recess, padding: 12 }}>
              <ScrollView nestedScrollEnabled>
                <T type="small" selectable style={{ fontFamily: 'monospace' }}>
                  {text}
                </T>
              </ScrollView>
            </View>
            <Button label="Share" icon="send" kind="primary" onPress={() => void Share.share({ message: text, title: `${mine.name || 'Superbot'} bot` }).catch(() => {})} />
          </View>
        </Section>

        <Section title="Import a bot">
          <View style={{ padding: 20, gap: 12 }}>
            <Field accessibilityLabel="Bot file" placeholder="Paste a bot file here" value={pasted} onChangeText={(t) => {
              setPasted(t);
              setDone('');
            }} multiline autoCorrect={false} autoCapitalize="none" style={{ minHeight: 96, textAlignVertical: 'top' }} />
            {read && !read.ok && (
              <T type="small" tone="danger" accessibilityLiveRegion="polite">
                Not taken in: {read.why.join('; ')}.
              </T>
            )}
            {read?.ok && (
              <>
                <T type="strong">{read.dna.name}, against this bot</T>
                {changes.length ? changes.map((c) => <T key={c} type="small">{`· ${c}`}</T>) : <T type="small" tone="muted">The same as this bot.</T>}
                <Field accessibilityLabel="Name for the copy" placeholder={`${read.dna.name} (copy)`} value={name} onChangeText={setName} autoCorrect={false} />
                <Button label="Keep a copy" icon="save" onPress={() => take(false)} />
                {!!read.dna.checks.length && <Button label="Keep it, and add its watches" icon="eye" kind="primary" onPress={() => take(true)} />}
              </>
            )}
            {!!done && (
              <T type="small" tone="success" accessibilityLiveRegion="polite">
                {done}
              </T>
            )}
          </View>
        </Section>

        {!!kept.length && (
          <Section title="Kept bots">
            {kept.map((b) => (
              <Row
                key={b.name}
                icon="user"
                title={b.name}
                detail="A copy. It does not run by itself."
                onPress={() => void Share.share({ message: b.dna, title: `${b.name} bot` }).catch(() => {})}
                label={`Share ${b.name}`}
                action={<Round label={`Forget ${b.name}`} icon="close" onPress={() => bot.forgetBot(b.name)} />}
              />
            ))}
          </Section>
        )}
      </ScrollView>
    </Screen>
  );
}
