import { router } from 'expo-router';
import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { hubAddress } from '../../client/hub';
import type { Account, Client } from '../../client/types';
import type { Settings } from '../../logic/settings';
import type { IconName } from '../../ui/Icon';
import { Button, Screen, T, Title, Toggle, usePalette } from '../../ui/kit';
import { useApp } from '../../ui/state';

const PERMISSIONS: { key: keyof Settings; label: string; hint: string; icon: IconName }[] = [
  { key: 'microphone', label: 'Microphone', hint: 'Record voice notes. Android asks too.', icon: 'mic' },
  { key: 'botCalls', label: 'Let the bot call me', hint: 'Never between 22:00 and 08:00.', icon: 'phone' },
  { key: 'approve', label: 'Allow actions from this phone', hint: 'When off, you can refuse but not allow.', icon: 'check' },
  { key: 'notifications', label: 'Notifications', hint: 'Saved for later. The app cannot send any yet.', icon: 'bell' },
];

function Section({ title, children }: { title: string; children: ReactNode }) {
  const palette = usePalette();
  return (
    <View style={{ gap: 10 }}>
      <T type="heading" style={{ paddingHorizontal: 8 }}>
        {title}
      </T>
      <View style={{ backgroundColor: palette.surface1, borderRadius: 24, overflow: 'hidden' }}>{children}</View>
    </View>
  );
}

export default function SettingsScreen() {
  const { client, signedIn, settings, setSetting, paired, machines } = useApp();
  const [loaded, setLoaded] = useState<{ from: Client; account: Account | null } | null>(null);
  const [service, setService] = useState('');
  const address = hubAddress(process.env.EXPO_PUBLIC_HUB_URL);

  const load = useCallback(
    () => client.account().then((account) => setLoaded({ from: client, account }), () => setLoaded({ from: client, account: null })),
    [client],
  );
  useEffect(() => void load(), [load]);
  // What an earlier sign-in loaded is not this one's.
  const now = loaded?.from === client ? loaded : null;
  const account = now?.account;

  async function check() {
    setService('Checking…');
    setService((await client.health()) ? 'The service is reachable.' : 'The service did not answer.');
  }

  return (
    <Screen>
      <Title>Settings</Title>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 32, gap: 28 }}>
        <Section title="What this phone may do">
          {PERMISSIONS.map(({ key, ...row }) => (
            <Toggle key={key} {...row} value={settings[key]} onChange={(on) => setSetting(key, on)} />
          ))}
          <T type="small" tone="subtle" style={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: 18 }}>
            Kept on this phone only. No server reads or enforces these yet.
          </T>
        </Section>

        {signedIn && (
          <Section title="Superbot">
            <View style={{ padding: 20, gap: 12 }}>
              <View>
                <T type="strong">{paired ? 'Connected to your computer' : 'Not connected to a computer'}</T>
                <T type="small" tone="muted">
                  {!paired
                    ? 'Connect one and the superbot works there, with its keys and coding agents.'
                    : (machines.data?.filter((m) => m.live).map((m) => m.name).join(', ') || 'None') + ' on now'}
                </T>
              </View>
              <Button label="Your computer" onPress={() => router.push('/computer')} />
              {paired && <Button label="Choose a model" onPress={() => router.push('/model')} />}
            </View>
          </Section>
        )}

        <Section title="Account">
          <View style={{ padding: 20, gap: 12 }}>
            {signedIn ? (
              <>
                <View>
                  <T type="strong">{account ? `Signed in as ${account.name ?? account.user}` : 'Signed in'}</T>
                  <T type="small" tone={now && !account ? 'warning' : 'muted'} accessibilityLiveRegion="polite">
                    {!now
                      ? 'Loading your account…'
                      : !account
                        ? 'Your account could not be loaded. You are still signed in.'
                        : account.requests === null
                          ? 'Usage could not be loaded.'
                          : `${account.requests} model requests reported`}
                  </T>
                </View>
                {now && !account && <Button label="Try again" onPress={() => void load()} />}
                <Button label="Conversations from your computer" icon="chat" onPress={() => router.push('/conversations')} />
                <Button label="Sign out" onPress={() => void client.signOut().catch(() => {})} />
              </>
            ) : (
              <>
                <View>
                  <T type="strong">Not signed in</T>
                  <T type="small" tone="muted">
                    Sign in to give your computer work and read its conversations.
                  </T>
                </View>
                <Button label="Sign in" kind="primary" icon="user" onPress={() => router.push('/sign-in')} />
              </>
            )}
            <T type="small" tone="subtle">
              {address ? `Service: ${address}` : 'No service address is set.'}
            </T>
            {address && <Button label="Check the service" onPress={() => void check()} />}
            {!!service && <T accessibilityLiveRegion="polite">{service}</T>}
          </View>
        </Section>
      </ScrollView>
    </Screen>
  );
}
