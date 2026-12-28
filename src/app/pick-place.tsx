import { Camera, Map as Ground, Marker } from '@maplibre/maplibre-react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { where } from '../phone/where';
import { useMapStyle } from '../ui/cards/ground';
import { Button, COLUMN, Field, Round, T, usePalette } from '../ui/kit';
import { useApp } from '../ui/state';

/** All of India, until the phone says where it is. */
const WIDE = { center: [78.9629, 20.5937] as [number, number], zoom: 3.6 };
const NEAR_ZOOM = 15;

/** A place they name, picked by pressing on a map that moves. Where the pin is goes nowhere but the phone. */
export default function PickPlace() {
  const palette = usePalette();
  const mapStyle = useMapStyle();
  const { bottom, top } = useSafeAreaInsets();
  const { bot } = useApp();
  const given = useLocalSearchParams<{ name?: string }>();
  const [name, setName] = useState(typeof given.name === 'string' ? given.name : '');
  const [view, setView] = useState<typeof WIDE | null>(null);
  const [pin, setPin] = useState<[number, number] | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  useEffect(() => {
    let on = true;
    void where().then((at) => on && setView(at ? { center: [at.lon, at.lat], zoom: NEAR_ZOOM } : WIDE));
    return () => void (on = false);
  }, []);

  async function save() {
    if (!pin) return;
    setBusy(true);
    const done = await bot.namePlace(name.trim(), { at: { lat: pin[1], lon: pin[0] } });
    setBusy(false);
    if (!done.ok) return setProblem(done.why);
    if (router.canGoBack()) router.back();
    else router.replace('/places');
  }

  return (
    <View style={{ flex: 1, backgroundColor: palette.canvas }}>
      <View style={{ flex: 1 }}>
        {view ? (
          <Ground mapStyle={mapStyle} style={{ flex: 1 }} logo={false} attribution={false} compass={false} touchPitch={false} onPress={(e) => setPin(e.nativeEvent.lngLat as [number, number])} onLongPress={(e) => setPin(e.nativeEvent.lngLat as [number, number])}>
            <Camera initialViewState={view} maxZoom={19} />
            {pin && (
              <Marker id="picked" lngLat={pin}>
                <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: palette.ink, borderWidth: 4, borderColor: palette.canvas }} />
              </Marker>
            )}
          </Ground>
        ) : (
          <T tone="muted" style={{ padding: 20, paddingTop: top + 72 }}>
            Finding where you are…
          </T>
        )}
      </View>
      <View style={{ position: 'absolute', top: top + 12, left: 12 }}>
        <Round label="Back" icon="back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/places'))} />
      </View>
      <View style={{ backgroundColor: palette.surface1, borderTopLeftRadius: 24, borderTopRightRadius: 24, marginTop: -20 }}>
        <View style={[COLUMN, { padding: 20, paddingBottom: bottom + 16, gap: 12 }]}>
          <T type="small" tone="muted" accessibilityLiveRegion="polite">
            {pin ? 'Press again to move the pin.' : 'Press the map where the place is.'}
          </T>
          <Field accessibilityLabel="Name" placeholder="Name, such as gym" value={name} onChangeText={setName} autoCorrect={false} maxLength={40} />
          {!!problem && (
            <T type="small" tone="danger" accessibilityLiveRegion="polite">
              {problem}
            </T>
          )}
          <Button label={busy ? 'Saving…' : 'Save this place'} kind="primary" disabled={!pin || !name.trim() || busy} onPress={() => void save()} />
        </View>
      </View>
    </View>
  );
}
