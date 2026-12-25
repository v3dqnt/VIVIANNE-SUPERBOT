import { Redirect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';

import type { Phones } from '../client/bot';
import type { Machine } from '../logic/jobs';
import { clerkDevices, type Device } from '../phone/clerk';
import { ago, Back, Button, Problem, Row, Screen, Section, T, usePalette } from '../ui/kit';
import { useWhileOpen } from '../ui/live';
import { useApp } from '../ui/state';

function MachineCard({ machine, onForget }: { machine: Machine; onForget: () => void }) {
  const palette = usePalette();
  const [sure, setSure] = useState(false);
  const [now] = useState(Date.now);
  const count = machine.seats.reduce((sum, s) => sum + s.models.length, 0);
  return (
    <View style={{ backgroundColor: palette.surface1, borderRadius: 24, padding: 20, gap: 12 }}>
      <View style={{ gap: 2 }}>
        <T type="strong">{machine.name}</T>
        <T type="small" tone={machine.live ? 'success' : 'muted'}>
          {machine.cloud ? 'Cloud machine, ' : 'Computer, '}
          {machine.live ? 'on' : `off, last on ${ago(machine.seen_at, now)}`}
        </T>
        <T type="small" tone="muted">
          {count ? `${count} models and coding agents` : machine.cloud ? 'It has no keys yet' : 'No models listed yet'}
        </T>
      </View>
      {!machine.live &&
        (sure ? (
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button label="Keep" style={{ flex: 1 }} onPress={() => setSure(false)} />
            <Button label="Remove" kind="danger" style={{ flex: 1 }} onPress={onForget} />
          </View>
        ) : (
          <Button label="Remove from the list" onPress={() => setSure(true)} />
        ))}
    </View>
  );
}

function PhoneRow({ phone, onForget }: { phone: Phones; onForget: () => void }) {
  const [sure, setSure] = useState(false);
  const [now] = useState(Date.now);
  if (sure) {
    return (
      <View style={{ flexDirection: 'row', gap: 10, padding: 16 }}>
        <Button label="Keep" style={{ flex: 1 }} onPress={() => setSure(false)} />
        <Button label={`Remove ${phone.name}`} kind="danger" style={{ flex: 1 }} onPress={onForget} />
      </View>
    );
  }
  const detail = phone.here ? 'This phone' : `Added ${ago(phone.since, now)}. Tap to remove it`;
  return <Row icon="user" title={phone.name} detail={detail} tone={phone.here ? 'success' : 'muted'} onPress={phone.here ? undefined : () => setSure(true)} />;
}

/** Everything that shares this account. Signing in is all that pairs them: the computers that do the work, and the phones that may give it. */
export default function Computer() {
  const { service, machines, refresh } = useApp();
  const [devices, setDevices] = useState<Device[]>([]);
  const [phones, setPhones] = useState<Phones[]>([]);
  const [problem, setProblem] = useState('');
  const look = useCallback(async () => {
    await Promise.all([refresh(), clerkDevices().then(setDevices, () => {}), service?.computers.phones().then(setPhones, () => {})]);
  }, [refresh, service]);
  useWhileOpen(look);
  if (!service) return <Redirect href="/sign-in" />;
  const all = machines.data ?? [];
  const forget = (gone: Promise<void>) => {
    setProblem('');
    gone.then(look, () => setProblem('It could not be removed. Try again.'));
  };

  return (
    <Screen>
      <Back title="Devices" />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40, gap: 28 }}>
        {machines.failed && <Problem what="Could not look for your computers." onRetry={() => void refresh()} />}
        {!!problem && (
          <T type="small" tone="warning" accessibilityLiveRegion="polite">
            {problem}
          </T>
        )}
        {!!machines.data && !all.length && (
          <View style={{ gap: 8 }}>
            <T type="heading">Add your computer</T>
            <T tone="muted">Open Vivianne on it and sign in with this account. It shows up here by itself, and I can work on it from then on.</T>
          </View>
        )}
        {!!all.length && (
          <View style={{ gap: 12 }}>
            <T type="heading">What does the work</T>
            {all.map((machine) => (
              <MachineCard key={machine.id} machine={machine} onForget={() => forget(service.computers.forgetMachine(machine.id))} />
            ))}
          </View>
        )}
        {!!phones.length && (
          <Section title="Can give them work">
            {phones.map((phone) => (
              <PhoneRow key={phone.id} phone={phone} onForget={() => forget(service.computers.forgetPhone(phone.id))} />
            ))}
            <T type="small" tone="subtle" style={{ paddingHorizontal: 20, paddingBottom: 18 }}>
              Every phone signed in to your account. Remove one you do not have any more, and change your password if somebody else does.
            </T>
          </Section>
        )}
        {!!devices.length && (
          <Section title="Signed in to your account">
            {devices.map((d) => (
              <Row key={d.id} icon="user" title={d.name} detail={[d.here ? 'This phone' : `Last here ${ago(d.at)}`, d.where].filter(Boolean).join(', ')} tone={d.here ? 'success' : 'muted'} />
            ))}
            <T type="small" tone="subtle" style={{ paddingHorizontal: 20, paddingBottom: 18 }}>
              They all share your conversations and what I know about you.
            </T>
          </Section>
        )}
      </ScrollView>
    </Screen>
  );
}
