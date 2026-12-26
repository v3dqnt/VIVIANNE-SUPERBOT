import { useState } from 'react';
import { Image, View } from 'react-native';

import { T, usePalette } from '../kit';

type Size = { width: number; height: number };

/** A picture that is on this phone, as large as its room allows and never larger than it is. */
export function Picture({ uri, alt, most, round = 14 }: { uri: string; alt?: string; most: Size; round?: number }) {
  const palette = usePalette();
  const [size, setSize] = useState<Size | null>(null);
  const [broken, setBroken] = useState(false);
  if (broken) return <T tone="muted">{alt || 'This picture could not be shown.'}</T>;
  const by = size ? Math.min(most.width / size.width, most.height / size.height, Math.max(1, 160 / size.width)) : 0;
  const shown = size ? { width: size.width * by, height: size.height * by } : { width: Math.min(most.width, 200), height: Math.min(most.height, 140) };
  return (
    <View style={{ ...shown, borderRadius: round, overflow: 'hidden', backgroundColor: size ? 'transparent' : palette.surface2 }}>
      <Image
        source={{ uri }}
        accessibilityLabel={alt || 'Picture'}
        resizeMode="contain"
        style={{ width: '100%', height: '100%' }}
        onLoad={({ nativeEvent }) => {
          // A browser does not say how large it is here.
          const { width, height } = nativeEvent.source ?? {};
          if (width && height) setSize({ width, height });
          else Image.getSize(uri, (w, h) => setSize({ width: w, height: h }), () => setBroken(true));
        }}
        onError={() => setBroken(true)}
      />
    </View>
  );
}
