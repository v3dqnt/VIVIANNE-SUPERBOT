import { router } from 'expo-router';
import { STEPS } from '../../phone/engine';
import { useWhileOpen } from '../../ui/live';
import { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { BRAIN } from '../../core/sarvam';
import { nameOf } from '../../logic/language';
import type { Switch } from '../../logic/settings';
import type { IconName } from '../../ui/Icon';
import { KeyBox } from '../../ui/KeyBox';
import { AboveKeyboard, Button, Fade, type Hue, Row, Screen, Section, T, Title, Toggle } from '../../ui/kit';
import { Profile } from '../../ui/Profile';
import { useApp, useWorld } from '../../ui/state';

const MAY: { key: Switch; label: string; hint: string; explain?: true; icon: IconName; hue?: Hue }[] = [
  { key: 'auto', label: 'Act by itself', explain: true, hint: 'Still asks before deleting or paying, and shows you what it wrote to somebody before it goes.', icon: 'done' },
  { key: 'notifications', label: 'Notifications', hint: 'When something matters while you are away.', icon: 'bell', hue: 'time' },
  { key: 'botCalls', label: 'Calls from Superbot', hint: 'When it is urgent, or you asked for it. At night only if you asked.', icon: 'phone', hue: 'time' },
  { key: 'microphone', label: 'Microphone', hint: 'For voice notes and calls. Android asks too.', icon: 'mic' },
  { key: 'approve', label: 'Approve from this phone', hint: 'When off, you can refuse here but not allow.', icon: 'inbox' },
  { key: 'review', label: 'Look back each evening', hint: 'After 9 pm it asks about one change to how it works for you. It changes nothing until you answer.', icon: 'clock' },
];

function Leave() {
  const { engine } = useApp();
  const [step, setStep] = useState<'' | 'sure' | 'busy'>('');
  if (step === 'busy') return <T tone="muted" style={{ padding: 20 }}>Signing out…</T>;
  if (!step) return <Row icon="out" title="Sign out" end="next" onPress={() => setStep('sure')} />;
  return (
    <View style={{ padding: 20, gap: 14 }}>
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
  const { engine, sarvam, shared, apps, settings, person, service, models, machines } = useApp();
  const { bot } = useApp();
  const [spent, setSpent] = useState<number | null>(null);
  useWhileOpen(useCallback(async () => setSpent(bot.used()), [bot]));
  const whatIfs = useWorld((w) => w.whatIfs.length);
  const bots = useWorld((w) => w.bots.length);
  const wearing = useWorld((w) => w.wearing);
  const on = machines.data?.filter((m) => m.live).map((m) => m.name).join(', ');
  // Not said before the first look is back.
  const off = machines.data?.length && (!machines.old || machines.failed) ? machines.data.map((m) => m.name).join(', ') : '';

  return (
    <Screen>
      <Title>Settings</Title>
      <AboveKeyboard>
        <Fade to="up" height={12} />
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 12, paddingTop: 4, paddingBottom: 32, gap: 28 }}>
          <Profile />
          <Section title="Usage and limits">
            <Row icon="clock" title="Background steps today" value={spent == null ? 'Unavailable' : spent + ' / ' + STEPS} detail="Resets daily. Chat messages don’t count toward this limit." />
          </Section>

          <Section title="Superbot">
            {(sarvam || service) && <Row icon="chat" hue="work" title="Model" value={models.brain === BRAIN ? 'Sarvam 105B' : models.brain} onPress={() => router.push('/model')} />}
            <Row icon="place" hue="work" title="Places" detail="Save locations and manage arrival reminders." onPress={() => router.push('/places')} />
            <Row icon="user" hue="work" title="Bots" detail="Create, switch, share or import a bot." value={wearing?.name ?? 'Superbot'} onPress={() => router.push('/share-bot')} />
            <Row icon="globe" title="Reply language" detail="When it writes and speaks." value={nameOf(settings.language) || 'Automatic'} onPress={() => router.push('/language')} />
            <KeyBox name="Sarvam key" saved={shared ? 'Saved for all your devices' : undefined} where={`From dashboard.sarvam.ai.${person ? ' Kept encrypted in your account.' : ''}`} removal={person ? 'This removes it from all your devices. Superbot cannot think or speak without one.' : 'Superbot cannot think or speak without a key.'} has={!!sarvam} save={engine.useSarvam} forget={engine.forgetSarvam} />
          </Section>

          <Section title="Connected">
            <Row icon="apps" hue="watch" title="Apps" onPress={() => router.push(apps ? '/apps' : '/sign-in')} />
            <Row icon="chat" hue="work" title="Other bots" detail={bots ? `${bots} known` : 'Bots you write to, and that write to you'} onPress={() => router.push('/bots')} />
            {person && <Row icon="memory" hue="watch" title="Memory" detail={whatIfs ? `${whatIfs} what-if${whatIfs === 1 ? '' : 's'} open` : undefined} onPress={() => router.push('/memory')} />}
            {person && <Row icon="devices" hue="work" title="Devices" detail={on ? `${on} on` : off ? `${off} offline` : undefined} onPress={() => router.push('/computer')} />}
          </Section>

          <Section title="Permissions">
            <Row icon="key" title="App permissions" detail="What it may do in each app, and taking it away." onPress={() => router.push('/permissions')} />
            {MAY.map(({ key, ...row }) => (
              <Toggle key={key} {...row} value={settings[key]} onChange={(to) => engine.setSetting(key, to)} />
            ))}
          </Section>

          {person && (
            <Section title="Account">
              <Leave />
            </Section>
          )}
        </ScrollView>
      </AboveKeyboard>
    </Screen>
  );
}
