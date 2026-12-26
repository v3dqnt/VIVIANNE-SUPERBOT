import { router } from 'expo-router';
import { Pressable, ScrollView, View } from 'react-native';

import { full, LANGUAGES, nameOf, voiceOf } from '../logic/language';
import { feel } from '../ui/feel';
import { Icon } from '../ui/Icon';
import { Back, Screen, T, usePalette } from '../ui/kit';
import { useApp } from '../ui/state';

const AUTOMATIC = { code: '', own: 'Automatic', name: 'The language you write or speak' };

/** What the bot writes and speaks, whatever it hears. */
export default function Language() {
  const palette = usePalette();
  const { engine, settings } = useApp();
  return (
    <Screen>
      <Back title="Reply language" />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 32, gap: 16 }}>
        <T type="small" tone="muted" style={{ paddingHorizontal: 20 }}>
          Superbot writes and speaks in it. Where there is no voice for a language yet, the row says what you will hear instead.
        </T>
        <View accessibilityRole="radiogroup" style={{ borderRadius: 24, overflow: 'hidden', backgroundColor: palette.surface1 }}>
          {[AUTOMATIC, ...LANGUAGES].map(({ code, name, own }) => {
            const on = settings.language === code;
            const voiceless = !!code && !full(code) ? `No voice yet: calls and read aloud are in ${nameOf(voiceOf(code))}.` : '';
            return (
              <Pressable
                key={code}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                aria-checked={on}
                accessibilityLabel={[own === name ? name : `${name}, ${own}`, voiceless].filter(Boolean).join('. ')}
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
                  {!!voiceless && (
                    <T type="small" tone="warning">
                      {voiceless}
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
