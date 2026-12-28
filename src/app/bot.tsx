import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { shortKey } from '../logic/envelope';
import { palName, SEALED } from '../logic/pals';
import { clock, day } from '../logic/when';
import { AboveKeyboard, Back, Button, Field, Round, Screen, Section, T, usePalette } from '../ui/kit';
import { useApp, useWorld } from '../ui/state';

const DID = { ask: 'asked', offer: 'offered', accept: 'accepted', decline: 'declined' } as const;

/** One bot: what was said with it, each with what its seal showed, and writing to it, which goes through the chat. */
export default function Bot() {
  const palette = usePalette();
  const { bot, apps } = useApp();
  const { id } = useLocalSearchParams<{ id: string }>();
  const pal = useWorld((w) => w.bots.find((p) => p.id === id));
  const [words, setWords] = useState('');
  const [problem, setProblem] = useState('');
  const [sure, setSure] = useState(false);
  const [now] = useState(Date.now);

  if (!pal) {
    return (
      <Screen>
        <Back title="Other bots" />
        <T tone="muted" style={{ paddingHorizontal: 20 }}>
          This bot is not in your list any more.
        </T>
      </Screen>
    );
  }
  const ask = () => {
    try {
      bot.askBot(pal.id, words);
      router.dismissTo('/');
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'It could not be started. Try again.');
    }
  };
  return (
    <Screen>
      <Back title={palName(pal)}>
        <Round label={`Forget ${palName(pal)}`} icon="close" onPress={() => setSure(true)} />
      </Back>
      <AboveKeyboard>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 32, gap: 20 }}>
          <View style={{ paddingHorizontal: 8, gap: 4 }}>
            <T type="small" tone="muted">
              {pal.via ? `Through ${pal.via.app}${pal.via.to ? `, ${pal.via.to}` : ''}` : 'No way to reach it is known yet.'}
            </T>
            <T type="small" tone="muted">
              {pal.key ? `Signs with key ${shortKey(pal.key)}` : 'Has not signed a message yet'}
            </T>
          </View>
          {sure && (
            <View style={{ flexDirection: 'row', gap: 10, paddingHorizontal: 8 }}>
              <Button label="Keep it" style={{ flex: 1 }} onPress={() => setSure(false)} />
              <Button
                label="Forget it"
                kind="danger"
                style={{ flex: 1 }}
                onPress={() => {
                  bot.forgetBot(pal.id);
                  router.back();
                }}
              />
            </View>
          )}
          <Section title="Said">
            {pal.talk.map((l) => {
              const ours = l.from === 'us';
              return (
                <View key={l.id} style={{ paddingHorizontal: 20, paddingVertical: 12, gap: 4, alignItems: ours ? 'flex-end' : 'flex-start' }}>
                  <View style={{ maxWidth: '88%', borderRadius: 18, padding: 12, gap: 4, backgroundColor: ours ? palette.surface3 : palette.surface2 }}>
                    <T type="label" tone="muted">
                      {ours ? 'You' : pal.bot || 'Them'} {DID[l.intent]}: {l.about}
                    </T>
                    {!!l.body && <T>{l.body}</T>}
                  </View>
                  <T type="label" tone={!ours && l.seal !== 'signed' ? 'warning' : 'subtle'}>
                    {`${day(l.at, now)} ${clock(l.at)}`}
                    {ours ? (l.seal === 'signed' ? ', signed by this phone' : '') : `, ${SEALED[l.seal].toLowerCase()}`}
                  </T>
                </View>
              );
            })}
            {!pal.talk.length && (
              <T tone="muted" style={{ padding: 20 }}>
                Nothing said yet.
              </T>
            )}
          </Section>
          <View style={{ paddingHorizontal: 8, gap: 10 }}>
            <Field accessibilityLabel={`What to ask ${palName(pal)}`} placeholder="Is Friday at 3 free?" value={words} onChangeText={setWords} multiline />
            {!!problem && (
              <T type="small" tone="warning" accessibilityLiveRegion="polite">
                {problem}
              </T>
            )}
            <Button label={apps ? 'Ask in the chat' : 'Connect an app to write'} kind="primary" icon="send" disabled={!words.trim() || !apps} onPress={ask} />
            <T type="small" tone="subtle">
              It writes the message in a new conversation. You see it, and send it yourself.
            </T>
          </View>
        </ScrollView>
      </AboveKeyboard>
    </Screen>
  );
}
