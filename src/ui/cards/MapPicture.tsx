import { useEffect, useMemo, useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import Svg, { Polyline } from 'react-native-svg';

import type { Card } from '../../logic/cards/card';
import { decode, far, frame, long } from '../../logic/cards/places';
import { T, usePalette } from '../kit';
import { OWED, point, useMapStyle } from './ground';
import { Pin } from './Pin';
import { snapshot } from './snapshot';

const HEIGHT = 184;
const ON = { walk: 'on foot', cycle: 'by bicycle', drive: 'by car' };
export const wayText = (route: NonNullable<Card['route']>) => `${far(route.metres)}, about ${long(route.seconds)} ${ON[route.by as keyof typeof ON] ?? ''}`.trim();

function Picture({ card, width }: { card: Card; width: number }) {
  const palette = usePalette();
  const mapStyle = useMapStyle();
  const { route } = card;
  // With a way drawn, only where it leads.
  const items = route ? card.items.slice(0, 1) : card.items;
  const { center, zoom, line, pins } = useMemo(() => {
    const at = items.map(point);
    const way = route ? decode(route.line) : [];
    const { spot, ...view } = frame([...way, ...at.filter((p) => p !== null)], width, HEIGHT);
    return { ...view, line: way.map((p) => spot(p).map((v) => v.toFixed(1)).join(',')).join(' '), start: way[0], pins: at.map((p) => p && spot(p)) };
  }, [items.length, card, width]); // eslint-disable-line react-hooks/exhaustive-deps -- `items` and `route` are parts of the card
  const key = `${mapStyle} ${center} ${zoom}`;
  const [made, setMade] = useState<{ key: string; uri: string | null }>({ key: '', uri: null });
  useEffect(() => {
    let there = true;
    snapshot({ mapStyle, center, zoom, width: Math.round(width), height: HEIGHT }).then((uri) => there && setMade({ key, uri }), () => there && setMade({ key, uri: null }));
    return () => void (there = false);
  }, [mapStyle, center, zoom, width, key]);
  return (
    <>
      {made.key === key && made.uri && <Image source={{ uri: made.uri }} style={{ position: 'absolute', width, height: HEIGHT }} />}
      {!!line && (
        <Svg width={width} height={HEIGHT} style={{ position: 'absolute' }}>
          <Polyline points={line} fill="none" stroke={palette.canvas} strokeWidth={8} strokeLinecap="round" strokeLinejoin="round" />
          <Polyline points={line} fill="none" stroke={palette.ink} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      )}
      {pins.map((p, n) =>
        p ? (
          <View key={n} style={{ position: 'absolute', left: p[0] - 13, top: p[1] - 13 }}>
            <Pin n={n + 1} />
          </View>
        ) : null,
      ).toReversed()}
      {made.key === key && !made.uri && (
        <T type="label" tone="muted" style={{ position: 'absolute', left: 12, top: 10 }}>
          The map could not be fetched.
        </T>
      )}
    </>
  );
}

/** A still map with the places on it. Pressed, it opens as one that moves. */
export function MapPicture({ card, onOpen }: { card: Card; onOpen: () => void }) {
  const palette = usePalette();
  const [width, setWidth] = useState(0);
  if (!card.items.some(point)) return null;
  return (
    <View style={{ gap: 6, paddingBottom: 6 }}>
      <Pressable
        accessibilityRole="imagebutton"
        accessibilityLabel={`Map with ${card.route ? `the way to ${card.items[0]!.title}` : card.items.map((i) => i.title).join(', ')}. Opens a larger one.`}
        onPress={onOpen}
        onLayout={({ nativeEvent: { layout } }) => setWidth(Math.round(layout.width))}
        style={({ pressed }) => ({ height: HEIGHT, borderRadius: 18, overflow: 'hidden', backgroundColor: palette.recess, opacity: pressed ? 0.85 : 1 })}
      >
        {width > 0 && <Picture card={card} width={width} />}
      </Pressable>
      <T type="label" tone="subtle" style={{ paddingHorizontal: 6 }}>
        {OWED}
      </T>
      {card.route && (
        <T type="strong" style={{ paddingHorizontal: 6 }}>
          {wayText(card.route)}
        </T>
      )}
    </View>
  );
}
