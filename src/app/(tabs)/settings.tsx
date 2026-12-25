import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';

import type { Account } from '../../client/types';
import { BRAIN } from '../../core/sarvam';
import type { Settings } from '../../logic/settings';
import type { Service } from '../../phone/engine';
import type { IconName } from '../../ui/Icon';
import { KeyBox } from '../../ui/KeyBox';
import { AboveKeyboard, Button, Row, Screen, Section, T, Title, Toggle } from '../../ui/kit';
import { useApp } from '../../ui/state';

const MAY: { key: keyof Settings; label: string; hint: string; explain?: true; icon: IconName }[] = [
  { key: 'auto', label: 'Act by itself', explain: true, hint: 'Still asks before deleting or paying.', icon: 'check' },
  { key: 'notifications', label: 'Notifications', hint: 'When something matters while you are away.', icon: 'bell' },
  { key: 'botCalls', label: 'Calls from Superbot', hint: 'When it is urgent, or you asked for it. At night only if you asked.', icon: 'phone' },
  { key: 'microphone', label: 'Microphone', hint: 'For voice notes and calls. Android asks too.', icon: 'mic' },
  { key: 'approve', label: 'Approve from this phone', hint: 'When off, you can refuse here but not allow.', icon: 'inbox' },
];

function Leave() {
  const { engine } = useApp();
  const [step, setStep] = useState<'' | 'sure' | 'busy'>('');
  if (step === 'busy') return <T tone="muted">Signing out…</T>;
  if (!step) return <Button label="Sign out" onPress={() => setStep('sure')} />;
  return (
    <View style={{ gap: 12 }}>
      <T type="small" tone="muted">
        Removes your conversations, keys and reminders from this phone. Your account keeps its copy.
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
  const { engine, sarvam, shared, apps, settings, person, stale, service, models, machines } = useApp();
  const [loaded, setLoaded] = useState<{ of: Service; account: Account | null } | null>(null);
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
          <Section title="Model">
            <KeyBox name="Sarvam key" saved={shared ? 'Saved for all your devices' : undefined} where={`From dashboard.sarvam.ai.${person ? ' Kept encrypted in your account.' : ''}`} has={!!sarvam} save={engine.useSarvam} forget={engine.forgetSarvam} />
            {(sarvam || service) && <Row label="Choose a model" detail={models.worker ? `Coding work: ${models.worker.name}` : undefined} title={models.brain === BRAIN ? 'Sarvam 105B' : models.brain} onPress={() => router.push('/model')} />}
          </Section>

          <Section title="Connected">
            <Row icon="activity" title="Apps" onPress={() => router.push(apps ? '/apps' : '/sign-in')} />
            {person && <Row icon="eye" title="Memory" onPress={() => router.push('/memory')} />}
            {person && <Row icon="user" title="Devices" detail={on ? `${on} on` : undefined} onPress={() => router.push('/computer')} />}
          </Section>

          <Section title="Permissions">
            {MAY.map(({ key, ...row }) => (
              <Toggle key={key} {...row} value={settings[key]} onChange={(to) => engine.setSetting(key, to)} />
            ))}
          </Section>

          <Section title="Account">
            <View style={{ padding: 20, gap: 12 }}>
              {person ? (
                <>
                  <View>
                    <T type="strong">{person.name ?? 'Signed in'}</T>
                    {(stale || (now && !now.account)) && (
                      <T type="small" tone="warning" accessibilityLiveRegion="polite">
                        {stale ? 'Sign in again to keep syncing.' : 'Your account could not be reached. Changes are sent later.'}
                      </T>
                    )}
                  </View>
                  {stale && <Button label="Sign in again" kind="primary" onPress={() => router.push('/sign-in')} />}
                  <Leave />
                </>
              ) : (
                <Button label="Sign in" kind="primary" icon="user" onPress={() => router.push('/sign-in')} />
              )}
            </View>
          </Section>
        </ScrollView>
      </AboveKeyboard>
    </Screen>
  );
}
