import { Redirect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';

import type { Phones } from '../client/bot';
import type { Known } from '../logic/devices';
import type { Machine } from '../logic/jobs';
import { clerkDevices } from '../phone/clerk';
import { ago, Back, Button, Problem, Row, Screen, Section, T, usePalette } from '../ui/kit';
import { useWhileOpen } from '../ui/live';
import { useApp } from '../ui/state';

function MachineCard({ machine, checking, onForget }: { machine: Machine; /** Remembered, and not yet heard of. */ checking: boolean; onForget: () => void }) {
  const palette = usePalette();
  const [sure, setSure] = useState(false);
  const [now] = useState(Date.now);
  const count = machine.seats.reduce((sum, s) => sum + s.models.length, 0);
  return (
    <View style={{ backgroundColor: palette.surface1, borderRadius: 24, padding: 20, gap: 12 }}>
      <View style={{ gap: 2 }}>
        <T type="strong">{machine.name}</T>
        <T type="small" tone={machine.live ? 'success' : 'subtle'}>
          {machine.cloud ? 'Cloud machine, ' : 'Computer, '}
          {machine.live ? 'on' : checking ? 'checking' : `offline, last seen ${ago(machine.seen_at, now)}`}
        </T>
        {!count && (
          <T type="small" tone="muted">
            {machine.cloud ? 'No keys yet' : 'No models yet'}
          </T>
        )}
      </View>
      {!machine.live &&
        (sure ? (
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button label="Keep" style={{ flex: 1 }} onPress={() => setSure(false)} />
            <Button label="Remove" kind="danger" style={{ flex: 1 }} onPress={onForget} />
          </View>
        ) : (
          <Button label="Remove" onPress={() => setSure(true)} />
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
  const detail = phone.here ? 'This phone' : `Added ${ago(phone.since, now)}`;
  return <Row icon="mobile" end="close" label={phone.here ? undefined : `Remove ${phone.name}`} title={phone.name} detail={detail} tone={phone.here ? 'success' : 'muted'} onPress={phone.here ? undefined : () => setSure(true)} />;
}

/** Everything that shares this account. Signing in is all that pairs them: the computers that do the work, and the phones that may give it. */
export default function Computer() {
  const { engine, person, service, machines, refresh, forgetMachine } = useApp();
  const user = person?.user ?? null;
  // Remembered first, then what each look brings. All of it belongs to one person.
  const [had, setHad] = useState<Known & { of: string | null }>({ of: null });
  const mine: Known = had.of === user ? had : {};
  const put = useCallback((part: (was: Known) => Known) => setHad((was) => {
    const old = was.of === user ? was : { of: user };
    return { ...old, ...part(old) };
  }), [user]);
  const keep = useCallback((part: Known) => {
    put(() => part);
    if (user) void engine.known.keep(user, (was) => ({ ...was, ...part })).catch(() => {});
  }, [engine, user, put]);
  useEffect(() => {
    if (user) void engine.known.read(user).then((known) => put((was) => ({ phones: was.phones ?? known.phones, sessions: was.sessions ?? known.sessions })));
  }, [engine, user, put]);
  const [problem, setProblem] = useState('');
  const look = useCallback(async () => {
    await Promise.all([refresh(), clerkDevices().then((sessions) => keep({ sessions }), () => {}), service?.computers.phones().then((phones) => keep({ phones }), () => {})]);
  }, [refresh, service, keep]);
  useWhileOpen(look);
  if (!service) return <Redirect href="/sign-in" />;
  const all = machines.data ?? [];
  const phones: Phones[] = mine.phones ?? [];
  const devices = mine.sessions ?? [];
  const forgetPhone = async (id: string) => {
    await service.computers.forgetPhone(id);
    keep({ phones: phones.filter((p) => p.id !== id) });
  };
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
            <T tone="muted">Open Vivianne on it and sign in with this account.</T>
          </View>
        )}
        {!!all.length && (
          <View style={{ gap: 12 }}>
            <T type="heading">Computers</T>
            {all.map((machine) => (
              <MachineCard key={machine.id} machine={machine} checking={!!machines.old && !machines.failed} onForget={() => forget(forgetMachine(machine.id))} />
            ))}
          </View>
        )}
        {!!phones.length && (
          <Section title="Phones">
            {phones.map((phone) => (
              <PhoneRow key={phone.id} phone={phone} onForget={() => forget(forgetPhone(phone.id))} />
            ))}
          </Section>
        )}
        {!!devices.length && (
          <Section title="Signed in">
            {devices.map((d) => (
              <Row key={d.id} icon="mobile" title={d.name} detail={[d.here ? 'This phone' : `Last here ${ago(d.at)}`, d.where].filter(Boolean).join(', ')} tone={d.here ? 'success' : 'muted'} />
            ))}
          </Section>
        )}
      </ScrollView>
    </Screen>
  );
}
