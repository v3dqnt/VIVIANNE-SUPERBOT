import { Redirect } from 'expo-router';
import { type ComponentRef, useCallback, useRef, useState } from 'react';
import { Keyboard, ScrollView, TextInput, View } from 'react-native';

import { type Machine, pairingCode } from '../logic/jobs';
import { clerkDevices, type Device } from '../phone/clerk';
import { feel } from '../ui/feel';
import { AboveKeyboard, ago, Back, Button, Problem, Row, Screen, Section, T, TYPE, usePalette } from '../ui/kit';
import { useWhileOpen } from '../ui/live';
import { useApp } from '../ui/state';

function Command({ children }: { children: string }) {
  const palette = usePalette();
  return (
    <T type="code" selectable style={{ backgroundColor: palette.recess, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12 }}>
      {children}
    </T>
  );
}

function Pair({ onField }: { onField: (y: number) => void }) {
  const palette = usePalette();
  const { pair } = useApp();
  const [typed, setTyped] = useState('');
  const [problem, setProblem] = useState('');

  async function save() {
    const code = pairingCode(typed);
    if (!code) return setProblem('That is not the whole code. It has 26 letters and digits, in groups of five.');
    try {
      await pair(code);
      feel('done');
    } catch {
      setProblem('The code could not be kept on this phone. Try again.');
    }
  }

  return (
    <View style={{ gap: 12 }}>
      <T type="heading">Connect your computer</T>
      <T tone="muted">On your computer, sign in to Vivianne with this account and run these two in a terminal:</T>
      <Command>viv work on</Command>
      <Command>viv work pair</Command>
      <T tone="muted">The second one shows a code. Type it here. It never goes to the service, so nobody else can give your computer work.</T>
      <TextInput
        onLayout={(e) => onField(e.nativeEvent.layout.y)}
        accessibilityLabel="Pairing code"
        placeholder="XXXXX-XXXXX-XXXXX-XXXXX-XXXXX-X"
        placeholderTextColor={palette.subtle}
        selectionColor={palette.muted}
        autoCapitalize="characters"
        autoCorrect={false}
        autoComplete="off"
        multiline
        value={typed}
        onChangeText={(to) => {
          setTyped(to);
          setProblem('');
        }}
        style={[TYPE.code, { minHeight: 56, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 16, backgroundColor: palette.surface1, color: palette.ink }]}
      />
      {!!problem && (
        <T type="small" tone="warning" accessibilityLiveRegion="polite">
          {problem}
        </T>
      )}
      <Button label="Connect" kind="primary" disabled={!typed.trim()} onPress={() => void save()} />
    </View>
  );
}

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

/** Everything that shares this account: where it is signed in, which computers do the work, and the code that lets this phone give it to them. */
export default function Computer() {
  const { service, machines, paired, pair, refresh } = useApp();
  const [devices, setDevices] = useState<Device[]>([]);
  const [problem, setProblem] = useState('');
  const list = useRef<ComponentRef<typeof ScrollView>>(null);
  const field = useRef(0);
  useWhileOpen(
    useCallback(async () => {
      await Promise.all([refresh(), clerkDevices().then(setDevices, () => {})]);
    }, [refresh]),
  );
  if (!service) return <Redirect href="/sign-in" />;
  const all = machines.data ?? [];

  return (
    <Screen>
      <Back title="Devices" />
      <AboveKeyboard>
        <ScrollView
          ref={list}
          // Once the keyboard has taken its room, the field and the button below it go where they can be seen.
          onLayout={() => {
            if (paired === false && Keyboard.isVisible()) list.current?.scrollTo({ y: field.current - 16 });
          }}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40, gap: 28 }}
        >
          {paired === false && <Pair onField={(y) => (field.current = y)} />}
          {machines.failed && <Problem what="Could not look for your computers." onRetry={() => void refresh()} />}
          {!!all.length && (
            <View style={{ gap: 12 }}>
              <T type="heading">What does the work</T>
              {all.map((machine) => (
                <MachineCard
                  key={machine.id}
                  machine={machine}
                  onForget={() => {
                    setProblem('');
                    service.computers.forgetMachine(machine.id).then(refresh, () => setProblem('It could not be removed. Try again.'));
                  }}
                />
              ))}
              {!!problem && (
                <T type="small" tone="warning" accessibilityLiveRegion="polite">
                  {problem}
                </T>
              )}
            </View>
          )}
          {paired && !all.length && machines.data && (
            <T tone="muted">This phone has a code, but no computer has been on yet. Run “viv work on” on yours, and leave Vivianne open.</T>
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
          {!all.some((m) => m.cloud) && (
            <View style={{ gap: 8 }}>
              <T type="heading">When your computer is off</T>
              <T tone="muted">
                A cloud machine of yours can do the work. It runs the same program with “viv work --cloud”, and prints the command that gives it your keys. None is set up yet.
              </T>
            </View>
          )}
          {paired && (
            <View style={{ gap: 12 }}>
              <T type="heading">This phone is connected</T>
              <T tone="muted">If your computer refuses what you send, its code has changed. Disconnect and type the new one.</T>
              <Button label="Disconnect this phone" onPress={() => void pair(null).catch(() => setProblem('It could not be disconnected. Try again.'))} />
            </View>
          )}
        </ScrollView>
      </AboveKeyboard>
    </Screen>
  );
}
