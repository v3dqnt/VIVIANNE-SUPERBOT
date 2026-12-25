import { FlashList } from '@shopify/flash-list';
import { Redirect } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useState } from 'react';
import { Alert, View } from 'react-native';

import type { App } from '../core/composio';
import { Back, Button, Field, Problem, Row, Screen, T } from '../ui/kit';
import { useApp } from '../ui/state';

/** The apps the bot can use through Composio, the connected ones first. */
export default function Apps() {
  const { apps, bot } = useApp();
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<{ query: string; list: App[] } | null>(null);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState('');

  const load = useCallback(async () => {
    if (!apps) return;
    try {
      setFound({ query, list: await apps.apps(query) });
      setProblem('');
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'Your apps could not be loaded.');
    }
  }, [apps, query]);
  // Only what is still being looked for once the typing stops.
  useEffect(() => {
    const timer = setTimeout(() => void load(), found ? 350 : 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `found` only says whether this is the first time
  }, [load]);

  async function connect(app: App) {
    setBusy(app.slug);
    setProblem('');
    try {
      await WebBrowser.openBrowserAsync(await apps!.link(app.slug));
      await bot.connected();
      await load();
    } catch (error) {
      setProblem(error instanceof Error ? error.message : `${app.name} could not be connected.`);
    } finally {
      setBusy('');
    }
  }

  function letGo(app: App) {
    Alert.alert(`Disconnect ${app.name}?`, 'I can no longer use it. You can connect it again whenever you like.', [
      { text: 'Keep it', style: 'cancel' },
      {
        text: 'Disconnect',
        style: 'destructive',
        onPress: () => {
          setBusy(app.slug);
          void apps!
            .disconnect(app.slug)
            .then(load)
            .catch((error: unknown) => setProblem(error instanceof Error ? error.message : `${app.name} could not be disconnected.`))
            .finally(() => setBusy(''));
        },
      },
    ]);
  }

  if (!apps) return <Redirect href="/settings" />;
  return (
    <Screen>
      <Back title="Your apps" />
      <View style={{ paddingHorizontal: 20, paddingBottom: 12, gap: 12 }}>
        <Field accessibilityLabel="Search apps" placeholder="Search apps" value={query} onChangeText={setQuery} autoCapitalize="none" autoCorrect={false} />
        <T type="small" tone="muted">
          You sign in on each app’s own page. You can also just ask me for something, and I ask for the app I need.
        </T>
      </View>
      {!!problem && <Problem what={problem} onRetry={() => void load()} />}
      {!found && !problem && (
        <T tone="muted" style={{ paddingHorizontal: 20 }}>
          Loading…
        </T>
      )}
      {found && (
        <FlashList
          data={found.list}
          extraData={busy}
          keyExtractor={(app) => app.slug}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: 32 }}
          ListEmptyComponent={
            <T tone="muted" style={{ paddingHorizontal: 20 }}>
              No app by that name.
            </T>
          }
          renderItem={({ item }) => (
            <Row
              title={item.name}
              detail={item.connected ? 'Connected' : undefined}
              tone="success"
              action={
                item.own ? <Button label="Disconnect" disabled={!!busy} onPress={() => letGo(item)} />
                : item.connected ? <View />
                : <Button label={busy === item.slug ? 'Opening…' : 'Connect'} disabled={!!busy} onPress={() => void connect(item)} />
              }
            />
          )}
        />
      )}
    </Screen>
  );
}
