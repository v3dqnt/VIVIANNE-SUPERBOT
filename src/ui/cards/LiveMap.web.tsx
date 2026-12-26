import { View } from 'react-native';

import { T, usePalette } from '../kit';
import type { LiveMapProps } from './LiveMap';

/** The browser build is only for looking at screens: it has no map. */
export function LiveMap({ width, height }: LiveMapProps) {
  const palette = usePalette();
  return (
    <View style={{ width, height, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.recess }}>
      <T tone="muted">The map is only in the app.</T>
    </View>
  );
}
