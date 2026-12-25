import { FlashList } from '@shopify/flash-list';
import { Redirect } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, View } from 'react-native';

import { type App, shelf } from '../core/composio';
import { Back, Field, Problem, Round, Row, Screen, T } from '../ui/kit';
import { AppMark } from '../ui/Mark';
import { useApp } from '../ui/state';

type Line = App | string;

/** The apps the bot can use through the account: what is connected, the common ones, and a search over all of them. */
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
    if (busy) return;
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
    Alert.alert(`Disconnect ${app.name}?`, 'You can connect it again at any time.', [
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

  const lines = useMemo((): Line[] => {
    if (found?.query.trim()) return found.list;
    // The common ones need no answer from the service to be shown.
    const { connected, common } = shelf(found?.list ?? []);
    return [...(connected.length ? ['Connected', ...connected] : []), 'Common', ...common];
  }, [found]);

  if (!apps) return <Redirect href="/sign-in" />;
  return (
    <Screen>
      <Back title="Connected apps" />
      <View style={{ paddingHorizontal: 20, paddingBottom: 12 }}>
        <Field accessibilityLabel="Search all apps" placeholder="Search all apps" value={query} onChangeText={setQuery} autoCapitalize="none" autoCorrect={false} />
      </View>
      {!!problem && <Problem what={problem} onRetry={() => void load()} />}
      <FlashList
        data={lines}
        extraData={busy}
        getItemType={(line) => (typeof line === 'string' ? 'heading' : 'app')}
        keyExtractor={(line) => (typeof line === 'string' ? `heading ${line}` : line.slug)}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: 32 }}
        ListEmptyComponent={
          <T tone="muted" style={{ paddingHorizontal: 20 }}>
            No app by that name.
          </T>
        }
        renderItem={({ item }) =>
          typeof item === 'string' ? (
            <T type="heading" style={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 4 }}>
              {item}
            </T>
          ) : (
            <Row
              title={item.name}
              mark={<AppMark slug={item.slug} name={item.name} />}
              label={item.connected ? undefined : `Connect ${item.name}`}
              detail={busy !== item.slug ? undefined : item.own ? 'Disconnecting…' : 'Opening…'}
              end="plus"
              onPress={item.connected ? undefined : () => void connect(item)}
              action={item.own ? <Round label={`Disconnect ${item.name}`} icon="close" fill="transparent" disabled={!!busy} onPress={() => letGo(item)} /> : undefined}
            />
          )
        }
      />
    </Screen>
  );
}
