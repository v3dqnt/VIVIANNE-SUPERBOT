import { Tabs } from 'expo-router';
import { Platform, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '../../ui/Icon';
import { TYPE, usePalette } from '../../ui/kit';
import { useOver } from '../../ui/state';

const TABS: { name: string; title: string; icon: IconName }[] = [
  { name: 'index', title: 'Chat', icon: 'chat' },
  { name: 'activity', title: 'Activity', icon: 'activity' },
  { name: 'needs-you', title: 'Needs you', icon: 'inbox' },
  { name: 'settings', title: 'Settings', icon: 'settings' },
];

export default function TabsLayout() {
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  // Some phones (Samsung's, with gestures) draw their gesture bar over the app and still say it takes no room.
  const below = Platform.OS === 'android' ? Math.max(insets.bottom, 24) : insets.bottom;
  const wide = useWindowDimensions().width >= 700;
  const waiting = useOver().filter((o) => o.fresh).length;
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarHideOnKeyboard: true,
        tabBarPosition: wide ? 'left' : 'bottom',
        tabBarLabelPosition: 'below-icon',
        tabBarVariant: wide ? 'material' : 'uikit',
        tabBarActiveTintColor: palette.ink,
        tabBarInactiveTintColor: palette.subtle,
        tabBarStyle: wide
          ? { backgroundColor: palette.canvas, borderRightWidth: 0, minWidth: 96, paddingTop: insets.top + 12 }
          : { backgroundColor: palette.canvas, borderTopWidth: 0, height: 72 + below, paddingTop: 8, paddingBottom: below },
        tabBarIconStyle: { width: 64, height: 32 },
        tabBarLabelStyle: { ...TYPE.label, marginTop: 4 },
        tabBarBadgeStyle: { ...TYPE.label, backgroundColor: palette.warning, color: palette.canvas },
        sceneStyle: { backgroundColor: palette.canvas },
      }}
    >
      {TABS.map(({ name, title, icon }) => (
        <Tabs.Screen
          key={name}
          name={name}
          options={{
            title,
            tabBarIcon: ({ focused, color }) => (
              <View
                style={{
                  width: 60,
                  height: 32,
                  borderRadius: 16,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: focused && !wide ? palette.surface3 : 'transparent',
                }}
              >
                <Icon name={icon} size={22} color={color as string} />
              </View>
            ),
            ...(name === 'needs-you' && {
              tabBarBadge: waiting || undefined,
              tabBarAccessibilityLabel: waiting ? `Needs you, ${waiting} just finished` : 'Needs you',
            }),
          }}
        />
      ))}
    </Tabs>
  );
}
