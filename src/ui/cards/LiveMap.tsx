import { Camera, type CameraRef, GeoJSONSource, Layer, Map as Ground, Marker } from '@maplibre/maplibre-react-native';
import { useEffect, useMemo, useRef } from 'react';
import { View } from 'react-native';

import type { Card } from '../../logic/cards/card';
import { decode, frame } from '../../logic/cards/places';
import { useAccessibilityFlag, usePalette } from '../kit';
import { point, useMapStyle } from './ground';
import { Pin } from './Pin';

export type LiveMapProps = { card: Card; /** Which place is looked at, or -1. */ on: number; onPick: (n: number) => void; width: number; height: number };

/** A map that moves. */
export function LiveMap({ card, on, onPick, width, height }: LiveMapProps) {
  const palette = usePalette();
  const mapStyle = useMapStyle();
  const still = useAccessibilityFlag('reduceMotion');
  const camera = useRef<CameraRef>(null);
  const { route } = card;
  const way = useMemo(() => (route ? decode(route.line) : []), [route]);
  const items = route ? card.items.slice(0, 1) : card.items;
  const view = useMemo(() => {
    const { center, zoom } = frame([...way, ...items.map(point).filter((p) => p !== null)], width, height, 56);
    return { center, zoom };
  }, [way, card, width, height]); // eslint-disable-line react-hooks/exhaustive-deps -- `items` is a part of the card
  const picked = !route && card.items[on] ? point(card.items[on]) : null;
  const [lon, lat] = picked ?? [];
  const duration = still ? 0 : 400;
  useEffect(() => {
    if (lon !== undefined && lat !== undefined) camera.current?.easeTo({ center: [lon, lat], zoom: Math.max(view.zoom, 15), duration });
    else camera.current?.easeTo({ ...view, duration });
  }, [lon, lat, view, duration]);
  const line = useMemo(() => ({ type: 'Feature' as const, properties: {}, geometry: { type: 'LineString' as const, coordinates: way } }), [way]);
  return (
    <Ground mapStyle={mapStyle} style={{ width, height }} logo={false} attribution={false} compass={false} touchPitch={false}>
      <Camera ref={camera} initialViewState={view} maxZoom={19} />
      {way.length > 1 && (
        <GeoJSONSource id="way" data={line}>
          <Layer id="way-edge" type="line" layout={{ 'line-cap': 'round', 'line-join': 'round' }} paint={{ 'line-color': palette.canvas, 'line-width': 9 }} />
          <Layer id="way-line" type="line" layout={{ 'line-cap': 'round', 'line-join': 'round' }} paint={{ 'line-color': palette.ink, 'line-width': 5 }} />
        </GeoJSONSource>
      )}
      {way[0] && (
        <Marker id="start" lngLat={way[0]}>
          <View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: palette.canvas, borderWidth: 5, borderColor: palette.ink }} />
        </Marker>
      )}
      {items.map((item, n) => {
        const at = point(item);
        return at ? (
          <Marker key={`${n}${n === on}`} id={`p${n}`} lngLat={at} onPress={() => onPick(n)}>
            <Pin n={n + 1} on={n === on} />
          </Marker>
        ) : null;
      })}
    </Ground>
  );
}
