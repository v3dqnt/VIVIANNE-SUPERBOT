import { View } from 'react-native';

import { T, usePalette } from '../kit';

/** A place's number on a map. */
export function Pin({ n, on }: { n: number; on?: boolean }) {
  const palette = usePalette();
  const size = on ? 34 : 26;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.ink, borderWidth: 2, borderColor: palette.canvas }}>
      <T type="label" allowFontScaling={false} style={{ color: palette.canvas, fontFamily: 'GeneralSans-Regular' }}>
        {n}
      </T>
    </View>
  );
}
