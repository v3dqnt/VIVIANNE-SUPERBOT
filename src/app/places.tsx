import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { askToWatch, fence, mayWatch } from '../phone/fence';
import { Back, Button, Field, Round, Row, Screen, Section, T } from '../ui/kit';
import { useWhileOpen } from '../ui/live';
import { useApp, useWorld } from '../ui/state';

/** Ways to name one quickly, while they are there. */
const QUICK = ['home', 'work'];
const title = (name: string) => name.charAt(0).toUpperCase() + name.slice(1);

/** Reminders that wait for a place, the places they named, and whether the phone can tell while the app is closed. */
export default function Places() {
  const { bot } = useApp();
  const placed = useWorld((w) => w.placed);
  const named = useWorld((w) => w.named);
  const [watching, setWatching] = useState<boolean | null>(null);
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [busy, setBusy] = useState('');
  const [saved, setSaved] = useState('');
  const [problem, setProblem] = useState<{ quick: boolean; why: string } | null>(null);

  // Coming back from the phone's settings is a look too, and the places are given to it once it may watch.
  const look = useCallback(async () => {
    const on = await mayWatch();
    setWatching(on);
    if (on) await fence(bot.world().placed).catch(() => {});
  }, [bot]);
  useWhileOpen(look);

  async function allow() {
    const on = await askToWatch();
    setWatching(on);
    if (on) await fence(bot.world().placed).catch(() => {});
  }

  async function save(as: string, where: { here: true } | { address: string }) {
    setBusy(as);
    setProblem(null);
    setSaved('');
    try {
      const done = await bot.namePlace(as, where);
      if (!done.ok) return setProblem({ quick: 'here' in where, why: done.why });
      setName('');
      setAddress('');
      setSaved(`${title(as)} saved. Ask in chat for a reminder when you arrive.`);
    } catch {
      setProblem({ quick: 'here' in where, why: 'Could not save this place. Please try again.' });
    } finally {
      setBusy('');
    }
  }

  return (
    <Screen>
      <Back title="Places" />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 12, paddingTop: 4, paddingBottom: 32, gap: 28 }}>
        <T type="small" tone="muted" style={{ paddingHorizontal: 20 }}>
          Save a place, then ask in chat for a reminder when you arrive. Turn on background location below for reminders while the app is closed.
        </T>
        {!!saved && <T type="small" tone="success" accessibilityLiveRegion="polite" style={{ paddingHorizontal: 20 }}>{saved}</T>}
        <Section title="Your places">
          {named.length ? (
            named.map((n) => <Row key={n.name} icon="place" title={title(n.name)} detail={n.label} action={<Round label={`Forget ${n.name}`} icon="close" onPress={() => bot.forgetPlace(n.name)} />} />)
          ) : (
            <T tone="muted" style={{ padding: 20 }}>
              None yet. Save home or work here, or say in the chat: this is home.
            </T>
          )}
        </Section>

        <Section title="Use current location">
          <View style={{ padding: 20, gap: 12 }}>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              {QUICK.map((q) => (
                <Button key={q} label={busy === q ? 'Saving…' : `Set ${q}`} disabled={!!busy} style={{ flex: 1 }} onPress={() => void save(q, { here: true })} />
              ))}
            </View>
            {problem?.quick && (
              <T type="small" tone="danger" accessibilityLiveRegion="polite">
                {problem.why}
              </T>
            )}
          </View>
        </Section>

        <Section title="Add a place">
          <View style={{ padding: 20, gap: 12 }}>
            <Field accessibilityLabel="Name" placeholder="Name, such as gym" value={name} onChangeText={setName} autoCorrect={false} maxLength={40} />
            <T type="small" tone="muted">Pick a point on the map, or enter an address and tap Save.</T>
            <Field accessibilityLabel="Address"  placeholder="Street address and city" value={address} onChangeText={setAddress} />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button label="Pick on map" icon="place" disabled={!name.trim() || !!busy} style={{ flex: 1 }} onPress={() => router.push({ pathname: '/pick-place', params: { name: name.trim() } })} />
              <Button label={busy && busy === name.trim() ? 'Saving…' : 'Save'} kind="primary" disabled={!name.trim() || !address.trim() || !!busy} style={{ flex: 1 }} onPress={() => void save(name.trim(), { address: address.trim() })} />
            </View>
            {problem && !problem.quick && (
              <T type="small" tone="danger" accessibilityLiveRegion="polite">
                {problem.why}
              </T>
            )}
          </View>
        </Section>
        <Section title="Arrival reminders">
          {placed.length ? (
            placed.map((p) => (
              <Row
                key={p.id}
                icon={p.call ? 'phone' : 'place'}
                title={p.text}
                detail={`When you reach ${p.place}${p.inside ? ', after you leave it first' : ''}`}
                action={<Round label={`Forget: ${p.text}`} icon="close" onPress={() => bot.stopKeeping(p.id)} />}
              />
            ))
          ) : (
            <T tone="muted" style={{ padding: 20 }}>
              Nothing yet. In the chat, say: remind me to buy milk when I get home.
            </T>
          )}
        </Section>

        <Section title="While the app is closed">
          {watching === null ? (
            <T tone="muted" style={{ padding: 20 }}>
              Looking…
            </T>
          ) : watching ? (
            <Row icon="done" title="The phone tells it when you arrive" detail="Where you are stays on the phone." />
          ) : (
            <View style={{ padding: 20, gap: 12 }}>
              <T type="small" tone="muted">
                Allow background location so your phone can report arrivals while the app is closed. Delivery can depend on Android settings.
              </T>
              <Button label="Enable background location" icon="place" onPress={() => void allow()} />
            </View>
          )}
        </Section>

      </ScrollView>
    </Screen>
  );
}
