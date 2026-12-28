import { Pressable, View } from 'react-native';

import { feel } from '../feel';
import { T, usePalette } from '../kit';

/** One of a few, all in sight. */
export function Segments<Id extends string>({ name, all, value, onPick }: { name: string; all: { id: Id; label: string }[]; value: Id | null; onPick: (id: Id) => void }) {
  const palette = usePalette();
  return (
    <View style={{ gap: 6 }}>
      <T type="small" tone="muted">
        {name}
      </T>
      <View accessibilityRole="radiogroup" accessibilityLabel={name} style={{ flexDirection: 'row', backgroundColor: palette.recess, borderRadius: 16, padding: 4 }}>
        {all.map(({ id, label }) => {
          const on = id === value;
          return (
            <Pressable
              key={id}
              accessibilityRole="radio"
              accessibilityLabel={label}
              accessibilityState={{ checked: on }}
              aria-checked={on}
              onPress={() => {
                if (on) return;
                feel('tap');
                onPick(id);
              }}
              style={({ pressed }) => ({ flex: 1, minHeight: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, backgroundColor: on ? palette.surface3 : 'transparent', opacity: pressed ? 0.7 : 1 })}
            >
              <T type={on ? 'strong' : 'body'} tone={on ? 'ink' : 'muted'} numberOfLines={1} maxFontSizeMultiplier={1.4}>
                {label}
              </T>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
