import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { AGENTS, PROVIDERS, toneOf } from './brands';
import { T, usePalette } from './kit';

/** A provider's or coding agent's logo, as the desktop's picker draws it; without one, its first letter. */
export function Mark({ seat, id, name, size = 32 }: { seat: string; id: string; name: string; size?: number }) {
  const palette = usePalette();
  const brand = seat === 'harness' ? undefined : PROVIDERS[id];
  const agent = seat === 'harness' ? AGENTS[id.toLowerCase()] : undefined;
  const path = brand?.path ?? agent;
  return (
    <View
      aria-hidden
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.24,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: brand?.ground ?? (agent ? palette.surface3 : toneOf(name)),
      }}
    >
      {path ? (
        <Svg width={size * 0.58} height={size * 0.58} viewBox="0 0 24 24">
          <Path d={path} fill={brand?.ink ?? palette.ink} fillRule="evenodd" />
        </Svg>
      ) : (
        <T type="strong" allowFontScaling={false} style={{ color: '#ffffff', fontSize: size * 0.46, lineHeight: size * 0.62 }}>
          {(name[0] ?? '?').toUpperCase()}
        </T>
      )}
    </View>
  );
}
