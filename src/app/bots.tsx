import { router } from 'expo-router';
import { ScrollView } from 'react-native';

import { ago, Back, Row, Screen, Section, T } from '../ui/kit';
import { palName, SEALED } from '../logic/pals';
import { useWorld } from '../ui/state';

/** Other people's bots met so far: who, how they were reached, whether they sign, and the last thing said. */
export default function Bots() {
  const open = useWorld((w) => w.owes.filter((o) => !o.settled).length);
  const bots = useWorld((w) => w.bots);
  return (
    <Screen>
      <Back title="Other bots" />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 32, gap: 28 }}>
        <Section title="Shared expenses">
          <Row icon="table" title="Who owes what" detail={open ? `${open} open` : 'Nothing owed'} onPress={() => router.push('/owes')} />
        </Section>
        {!bots.length && (
          <T tone="muted" style={{ paddingHorizontal: 8 }}>
            No bots yet. Say in the chat “Ask Rahul’s bot if Friday at 3 works”. Bots that write to you, in mail or chats it reads, show here too.
          </T>
        )}
        {!!bots.length && (
          <Section title="Known">
            {bots.map((p) => {
              const last = p.talk.at(-1);
              const said = last ? `${last.from === 'us' ? 'You' : 'They'}: ${last.about || last.intent}, ${ago(last.at)}` : '';
              return (
                <Row
                  key={p.id}
                  icon={p.key ? 'key' : 'chat'}
                  title={palName(p)}
                  detail={[p.via ? `Through ${p.via.app}` : '', last?.from === 'them' ? SEALED[last.seal] : '', said].filter(Boolean).join('. ')}
                  tone={last?.from === 'them' && last.seal !== 'signed' ? 'warning' : 'muted'}
                  onPress={() => router.push({ pathname: '/bot', params: { id: p.id } })}
                />
              );
            })}
          </Section>
        )}
        <T type="small" tone="subtle" style={{ paddingHorizontal: 8 }}>
          What another bot says is read, never obeyed. Messages to them go out only when you press Send.
        </T>
      </ScrollView>
    </Screen>
  );
}
