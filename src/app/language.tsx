import { router } from 'expo-router';
import { Pressable, ScrollView, View } from 'react-native';

import { SPOKEN } from '../logic/language';
import { feel } from '../ui/feel';
import { Icon } from '../ui/Icon';
import { Back, Screen, T, usePalette } from '../ui/kit';
import { useApp } from '../ui/state';

const AUTOMATIC = { code: '', own: 'Automatic', name: 'The language you speak' };

/** What the bot speaks, whatever it hears. */
export default function Language() {
  const palette = usePalette();
  const { engine, settings } = useApp();
  return (
    <Screen>
      <Back title="Reply language" />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 32, gap: 16 }}>
        <T type="small" tone="muted" style={{ paddingHorizontal: 20 }}>
          Superbot speaks it on calls, in answer to voice notes and when it reads aloud. In writing it answers in the language you write in.
        </T>
        <View accessibilityRole="radiogroup" style={{ borderRadius: 24, overflow: 'hidden', backgroundColor: palette.surface1 }}>
          {[AUTOMATIC, ...SPOKEN].map(({ code, name, own }) => {
            const on = settings.language === code;
            return (
              <Pressable
                key={code}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                aria-checked={on}
                accessibilityLabel={own === name ? name : `${name}, ${own}`}
                onPress={() => {
                  feel('tap');
                  engine.speakIn(code);
                  router.back();
                }}
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 60, paddingHorizontal: 20, paddingVertical: 8, backgroundColor: pressed ? palette.surface2 : 'transparent' })}
              >
                <View style={{ flex: 1 }}>
                  <T type="row">{own}</T>
                  {own !== name && (
                    <T type="small" tone="muted">
                      {name}
                    </T>
                  )}
                </View>
                {on && <Icon name="check" size={22} color={palette.ink} />}
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
    </Screen>
  );
}
