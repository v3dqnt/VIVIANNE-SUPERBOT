import { useState } from 'react';
import { View } from 'react-native';

import type { Spot } from '../../core/acts';
import type { Card, Item } from '../../logic/cards/card';
import { type Deed, deedsOf } from '../../logic/cards/deeds';
import { feel } from '../feel';
import { HoldButton } from '../HoldButton';
import type { IconName } from '../Icon';
import { Button, Field, T } from '../kit';
import { openPlace, openThing } from '../links';
import { useApp } from '../state';
import { Chip } from './Chip';

const WAYS: { by: 'walk' | 'cycle' | 'drive'; label: string; icon: IconName }[] = [
  { by: 'walk', label: 'Walk', icon: 'walk' },
  { by: 'cycle', label: 'Cycle', icon: 'cycle' },
  { by: 'drive', label: 'Drive', icon: 'drive' },
];

/** What can be done with one thing on a card. A tap here is the person's own yes, so nothing asks again. */
export function Deeds({ card, item, spot, onFirst }: { card: Card; item: Item; spot: Spot; /** It is now the first one on its card. */ onFirst: () => void }) {
  const { bot, settings } = useApp();
  const [chosen, setChosen] = useState<Deed | null>(null);
  const [typed, setTyped] = useState('');
  const [doing, setDoing] = useState('');
  const [problem, setProblem] = useState('');
  const deeds = deedsOf(card.app, card.kind, item).filter((d) => item.did !== d.did);
  const changes = deeds.some((d) => d.how !== 'look');

  async function run(label: string, does: () => Promise<unknown>) {
    setProblem('');
    setDoing(label);
    try {
      await does();
      feel('done');
      setChosen(null);
      setTyped('');
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'It did not work. Try again.');
    }
    setDoing('');
  }
  const act = (deed: Deed) => run(deed.how === 'look' ? 'Fetching…' : 'One moment…', () => bot.act(spot, deed.key, typed));

  const trouble = !!problem && (
    <T type="small" tone="warning" accessibilityLiveRegion="assertive">
      {problem}
    </T>
  );
  if (doing) {
    return (
      <View style={{ minHeight: 48, justifyContent: 'center' }}>
        <T type="small" tone="muted" accessibilityLiveRegion="polite">
          {doing}
        </T>
      </View>
    );
  }
  if (chosen) {
    return (
      <View style={{ gap: 10 }}>
        {chosen.how === 'write' && (
          <>
            <T type="small" tone="muted">
              {chosen.ask}
            </T>
            <Field accessibilityLabel={chosen.ask} multiline autoFocus maxLength={5_000} value={typed} onChangeText={setTyped} style={{ maxHeight: 180, textAlignVertical: 'top' }} />
          </>
        )}
        {trouble}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button label="Go back" style={{ flex: 1 }} onPress={() => setChosen(null)} />
          {chosen.how === 'hold' ? <HoldButton label={chosen.label} onHeld={() => void act(chosen)} /> : <Button label="Send" kind="primary" disabled={!typed.trim()} style={{ flex: 1 }} onPress={() => void act(chosen)} />}
        </View>
      </View>
    );
  }
  const { join } = item.ids;
  const { lat, lon, place, url } = item;
  const here = lat !== undefined && lon !== undefined ? { lat, lon } : undefined;
  return (
    <View style={{ gap: 10 }}>
      {trouble}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {!!join && <Chip label="Join" onPress={() => openThing(join)} />}
        {card.kind === 'place' && here && WAYS.map(({ by, label, icon }) => <Chip key={by} label={label} icon={icon} spoken={`${label} there from where you are`} on={spot.item === 0 && card.route?.by === by} onPress={() => void run('Finding the way…', () => bot.route(spot, by).then(onFirst))} />)}
        {deeds.map((deed) => (
          <Chip
            key={deed.key}
            label={deed.how === 'hold' ? `${deed.label.charAt(0).toUpperCase()}${deed.label.slice(1).replace(/ it$/, '')}…` : deed.label}
            disabled={deed.how !== 'look' && !settings.approve}
            onPress={() => {
              setProblem('');
              if (deed.how === 'tap' || deed.how === 'look') void act(deed);
              else setChosen(deed);
            }}
          />
        ))}
        {card.kind === 'place' ? <Chip label="Maps" icon="external" spoken="Open in your maps app" onPress={() => openPlace(item.title, here)} /> : !!place && !/^https?:/.test(place) && <Chip label="Map" icon="place" spoken={`Open ${place} in your maps app`} onPress={() => openPlace(place)} />}
        {!!url && card.kind !== 'place' && <Chip label="Open" icon="external" spoken="Open in its own app" onPress={() => openThing(url)} />}
      </View>
      {changes && !settings.approve && (
        <T type="small" tone="muted">
          Allowing from this phone is off. Turn it on in Settings.
        </T>
      )}
    </View>
  );
}
