import { useMemo } from 'react';
import { ScrollView, View } from 'react-native';

import { grouped, off, SAID } from '../logic/permissions';
import { Back, Button, Row, Screen, Section, T, Toggle } from '../ui/kit';
import { useApp, useWorld } from '../ui/state';

/** Each app tool it has met, by app, with what it may do: one tap takes a tool or all of an app away, and gives it back. */
export default function Permissions() {
  const { bot, settings } = useApp();
  const tools = useWorld((w) => w.tools);
  const revoked = useWorld((w) => w.revoked);
  const parked = useWorld((w) => w.parked);
  const groups = useMemo(() => grouped(tools, revoked, settings.auto), [tools, revoked, settings.auto]);
  // Stopped when something was taken away, and allowed again since.
  const offered = useMemo(() => parked.filter((w) => !off(revoked, w.tool)), [parked, revoked]);
  return (
    <Screen>
      <Back title="App permissions" />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 32, gap: 28 }}>
        <T type="small" tone="muted" style={{ paddingHorizontal: 8 }}>
          What Superbot has used in your apps. Taken away, it is not used or watched until you allow it again. Deleting and paying always ask first.
        </T>
        {!!offered.length && (
          <Section title="Watch again?">
            {offered.map((w) => (
              <View key={w.id}>
                <Row icon="search" title={w.why} detail="Stopped when you took it away. It may be used again." />
                <View style={{ flexDirection: 'row', gap: 10, paddingHorizontal: 20, paddingBottom: 16 }}>
                  <Button label="Let it go" style={{ flex: 1 }} onPress={() => bot.letGo(w.id)} />
                  <Button label="Watch again" kind="primary" style={{ flex: 1 }} onPress={() => bot.watchAgain(w.id)} />
                </View>
              </View>
            ))}
          </Section>
        )}
        {!groups.length && (
          <T tone="muted" style={{ padding: 20 }}>
            Nothing yet. Tools show here once it has used them in your apps. To stop one any time, say in the chat: stop using my Gmail.
          </T>
        )}
        {groups.map((g) => (
          <Section key={g.key} title={g.app}>
            <Toggle
              label={`Use ${g.app}`}
              hint={g.off ? 'Off: none of its tools are used or watched, also ones it has not met yet.' : 'On: each tool as below.'}
              explain={g.off}
              icon="apps"
              value={!g.off}
              onChange={(on) => void (on ? bot.allowApp(g.key) : bot.revokeApp(g.key))}
            />
            {g.tools.map((p) => {
              const away = g.off || p.may === 'off';
              return (
                <Row
                  key={p.tool}
                  icon={away ? 'close' : p.may === 'reads' ? 'eye' : 'done'}
                  title={p.name}
                  detail={g.off ? `Taken away with all of ${g.app}` : SAID[p.may]}
                  tone={away ? 'warning' : 'muted'}
                  action={
                    g.off ? undefined : p.may === 'off' ? (
                      <Button label="Allow" accessibilityLabel={`Allow ${g.app}: ${p.name}`} onPress={() => bot.allow(p.tool)} />
                    ) : (
                      <Button label="Take away" accessibilityLabel={`Take away ${g.app}: ${p.name}`} onPress={() => bot.revoke(p.tool)} />
                    )
                  }
                />
              );
            })}
          </Section>
        ))}
      </ScrollView>
    </Screen>
  );
}
