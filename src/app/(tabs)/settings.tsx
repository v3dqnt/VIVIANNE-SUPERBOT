import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { health } from '../../client/hub';
import type { Account } from '../../client/types';
import type { Settings } from '../../logic/settings';
import { base, type Service } from '../../phone/engine';
import type { IconName } from '../../ui/Icon';
import { KeyBox } from '../../ui/KeyBox';
import { AboveKeyboard, Button, Row, Screen, Section, T, Title, Toggle } from '../../ui/kit';
import { useApp } from '../../ui/state';

const MAY: { key: keyof Settings; label: string; hint: string; icon: IconName }[] = [
  { key: 'auto', label: 'Act by myself', hint: 'I still ask before I delete, pay, or act on what someone else wrote.', icon: 'check' },
  { key: 'notifications', label: 'Notifications', hint: 'When something matters while you are away.', icon: 'bell' },
  { key: 'botCalls', label: 'Let me call you', hint: 'For reminders you want rung. Never between 22:00 and 08:00.', icon: 'phone' },
  { key: 'microphone', label: 'Microphone', hint: 'For voice notes and calls. Android asks too.', icon: 'mic' },
  { key: 'approve', label: 'Allow actions from this phone', hint: 'When off, you can refuse here but not allow.', icon: 'inbox' },
];

function Leave() {
  const { engine } = useApp();
  const [step, setStep] = useState<'' | 'sure' | 'busy'>('');
  if (step === 'busy') return <T tone="muted">Sending what is left, then signing out…</T>;
  if (!step) return <Button label="Sign out" onPress={() => setStep('sure')} />;
  return (
    <View style={{ gap: 12 }}>
      <T type="small" tone="muted">
        This takes your conversations, keys and reminders off this phone. What is in your account stays there.
      </T>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button label="Stay" style={{ flex: 1 }} onPress={() => setStep('')} />
        <Button
          label="Sign out"
          kind="danger"
          style={{ flex: 1 }}
          onPress={() => {
            setStep('busy');
            void engine.signOut().finally(() => setStep(''));
          }}
        />
      </View>
    </View>
  );
}

export default function SettingsScreen() {
  const { engine, sarvam, shared, apps, ownApps, settings, person, stale, service, models, machines } = useApp();
  const [loaded, setLoaded] = useState<{ of: Service; account: Account | null } | null>(null);
  const [answered, setAnswered] = useState('');
  useEffect(() => {
    if (service) service.hub.account().then((account) => setLoaded({ of: service, account }), () => setLoaded({ of: service, account: null }));
  }, [service]);
  const now = loaded?.of === service ? loaded : null;
  const on = machines.data?.filter((m) => m.live).map((m) => m.name).join(', ');

  return (
    <Screen>
      <Title>Settings</Title>
      <AboveKeyboard>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 32, gap: 28 }}>
          <Section title="What I think with">
            <KeyBox name="Sarvam" why="I think, hear, speak and read with Sarvam." saved={shared ? 'Key saved, for all your devices' : undefined} where={`From dashboard.sarvam.ai. It goes to Sarvam${person ? ', and locked to your account for your other devices' : ' only'}.`} has={!!sarvam} save={engine.useSarvam} forget={engine.forgetSarvam} />
            {(sarvam || service) && <Row title="Model" detail={models.direct && models.worker ? models.worker.name : models.brain} onPress={() => router.push('/model')} />}
          </Section>

          <Section title="Your apps">
            {apps && <Row title="Connected apps" detail="Mail, calendar, Slack and thousands more" onPress={() => router.push('/apps')} />}
            <KeyBox
              name="Composio"
              why={person ? 'Your apps work through your account. You can use a Composio key of your own instead.' : 'Lets me use your mail, calendar, Slack and thousands of other apps. Signed in, you need no key.'}
              where="From platform.composio.dev. It goes only to Composio."
              has={ownApps}
              save={engine.useComposio}
              forget={engine.forgetComposio}
            />
          </Section>

          <Section title="What I may do">
            {MAY.map(({ key, ...row }) => (
              <Toggle key={key} {...row} value={settings[key]} onChange={(to) => engine.setSetting(key, to)} />
            ))}
          </Section>

          {person && (
            <Section title="Shared with your account">
              <Row icon="eye" title="What I know about you" detail="Read it, and take back what you like" onPress={() => router.push('/memory')} />
              <Row icon="chat" title="Conversations" detail="From this phone and your computers" onPress={() => router.push('/conversations')} />
              <Row icon="user" title="Devices" detail={`${on || 'No computer'} on now`} onPress={() => router.push('/computer')} />
            </Section>
          )}

          <Section title="Account">
            <View style={{ padding: 20, gap: 12 }}>
              {person ? (
                <>
                  <View>
                    <T type="strong">Signed in{person.name ? ` as ${person.name}` : ''}</T>
                    <T type="small" tone={stale || (now && !now.account) ? 'warning' : 'muted'} accessibilityLiveRegion="polite">
                      {stale
                        ? 'The service wants you to sign in again. Until then nothing new is synced.'
                        : !now
                          ? 'Loading your account…'
                          : !now.account
                            ? 'Your account could not be reached. What you say is kept here and sent later.'
                            : now.account.requests === null
                              ? 'Usage could not be loaded.'
                              : `${now.account.requests} model requests reported by your computers`}
                    </T>
                  </View>
                  {stale && <Button label="Sign in again" kind="primary" onPress={() => router.push('/sign-in')} />}
                  <Leave />
                </>
              ) : (
                <>
                  <View>
                    <T type="strong">Not signed in</T>
                    <T type="small" tone="muted">
                      Use your Vivianne account. Then I remember you on every device, and can work on your computer.
                    </T>
                  </View>
                  <Button label="Sign in" kind="primary" icon="user" onPress={() => router.push('/sign-in')} />
                </>
              )}
              {base && (
                <Button
                  label="Check the service"
                  onPress={() => {
                    setAnswered('Checking…');
                    void health(base!).then((ok) => setAnswered(ok ? 'The service is reachable.' : 'The service did not answer.'));
                  }}
                />
              )}
              <T type="small" tone="subtle" accessibilityLiveRegion="polite">
                {answered || (base ? `Service: ${base}` : 'This copy of the app has no service address.')}
              </T>
            </View>
          </Section>
        </ScrollView>
      </AboveKeyboard>
    </Screen>
  );
}
