import { useMemo } from 'react';
import { ScrollView } from 'react-native';

import { grouped, SAID } from '../logic/permissions';
import { Back, Button, Row, Screen, Section, T } from '../ui/kit';
import { useApp, useWorld } from '../ui/state';

/** Each app tool it has met, by app, with what it may do, and one tap to take it away or give it back. */
export default function Permissions() {
  const { bot, settings } = useApp();
  const tools = useWorld((w) => w.tools);
  const revoked = useWorld((w) => w.revoked);
  const groups = useMemo(() => grouped(tools, revoked, settings.auto), [tools, revoked, settings.auto]);
  return (
    <Screen>
      <Back title="App permissions" />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 32, gap: 28 }}>
        <T type="small" tone="muted" style={{ paddingHorizontal: 8 }}>
          What Superbot has used in your apps. Taken away, it is not used or watched until you allow it again. Deleting and paying always ask first.
        </T>
        {!groups.length && (
          <T tone="muted" style={{ padding: 20 }}>
            Nothing yet. Tools show here once it has used them.
          </T>
        )}
        {groups.map((g) => (
          <Section key={g.app} title={g.app}>
            {g.tools.map((p) => (
              <Row
                key={p.tool}
                icon={p.may === 'off' ? 'close' : p.may === 'reads' ? 'eye' : 'done'}
                title={p.name}
                detail={SAID[p.may]}
                tone={p.may === 'off' ? 'warning' : 'muted'}
                action={
                  p.may === 'off' ? (
                    <Button label="Allow" accessibilityLabel={`Allow ${g.app}: ${p.name}`} onPress={() => bot.allow(p.tool)} />
                  ) : (
                    <Button label="Take away" accessibilityLabel={`Take away ${g.app}: ${p.name}`} onPress={() => bot.revoke(p.tool)} />
                  )
                }
              />
            ))}
          </Section>
        ))}
      </ScrollView>
    </Screen>
  );
}
