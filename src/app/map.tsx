import { Redirect, router } from 'expo-router';
import { useCallback, useState, useSyncExternalStore } from 'react';
import { ScrollView, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Spot } from '../core/acts';
import { FIX, OWED, RIGHTS } from '../ui/cards/ground';
import { LiveMap } from '../ui/cards/LiveMap';
import { wayText } from '../ui/cards/MapPicture';
import { Thing } from '../ui/cards/Thing';
import { COLUMN, Round, T, usePalette } from '../ui/kit';
import { openThing } from '../ui/links';
import { useApp } from '../ui/state';
import { viewedMap } from '../ui/viewing';

function Places({ at }: { at: Spot }) {
  const palette = usePalette();
  const { chat } = useApp();
  const { width, height } = useWindowDimensions();
  const { top, bottom } = useSafeAreaInsets();
  const subscribe = useCallback((run: () => void) => chat.subscribe(at.message, run), [chat, at.message]);
  const card = useSyncExternalStore(subscribe, () => chat.get(at.message)?.cards?.[at.card]);
  const [on, setOn] = useState(card?.items.length === 1 ? 0 : -1);
  const [tall, setTall] = useState(0);
  if (!card) return <Redirect href="/" />;
  // The way is drawn to the first, which a new way puts there.
  const pick = (n: number) => setOn(n === on ? -1 : n);
  return (
    <View style={{ flex: 1, backgroundColor: palette.canvas }}>
      <View style={{ flex: 1 }} onLayout={({ nativeEvent: { layout } }) => setTall(Math.round(layout.height))}>
        {tall > 0 && <LiveMap card={card} on={on} onPick={setOn} width={width} height={tall} />}
      </View>
      <View style={{ position: 'absolute', top: top + 12, left: 12 }}>
        <Round label="Back" icon="back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      </View>
      <View style={{ backgroundColor: palette.surface1, borderTopLeftRadius: 24, borderTopRightRadius: 24, marginTop: -20, maxHeight: height * 0.48 }}>
        <ScrollView contentContainerStyle={[COLUMN, { padding: 8, paddingBottom: bottom + 12, gap: 2 }]}>
          {card.route && (
            <T type="minor" accessibilityLiveRegion="polite" style={{ paddingHorizontal: 10, paddingVertical: 8 }}>
              {wayText(card.route)}
            </T>
          )}
          {card.items.map((item, n) => (
            <Thing key={`${item.title} ${item.lat} ${item.lon}`} card={card} item={item} spot={{ ...at, item: n }} open={n === on} onOpen={() => pick(n)} onFirst={() => setOn(0)} />
          ))}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, paddingHorizontal: 10, paddingTop: 8 }}>
            <T type="label" tone="muted" accessibilityRole="link" onPress={() => openThing(RIGHTS)} style={{ paddingVertical: 8 }}>
              {OWED}
            </T>
            <T type="label" tone="muted" accessibilityRole="link" onPress={() => openThing(FIX)} style={{ paddingVertical: 8, textDecorationLine: 'underline' }}>
              Fix the map
            </T>
          </View>
        </ScrollView>
      </View>
    </View>
  );
}

/** The places of one card, on a map that moves. */
export default function MapScreen() {
  const [at] = useState(viewedMap);
  return at ? <Places at={at} /> : <Redirect href="/" />;
}
