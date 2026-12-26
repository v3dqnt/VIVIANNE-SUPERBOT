import { Tabs } from 'expo-router';
import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '../../ui/Icon';
import { TYPE, usePalette } from '../../ui/kit';
import { PillBar } from '../../ui/PillBar';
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
  const wide = useWindowDimensions().width >= 700;
  const waiting = useOver().filter((o) => o.fresh).length;
  return (
    <Tabs
      tabBar={wide ? undefined : (props) => <PillBar {...props} />}
      screenOptions={{
        headerShown: false,
        tabBarPosition: wide ? 'left' : 'bottom',
        tabBarLabelPosition: 'below-icon',
        tabBarVariant: 'material',
        tabBarActiveTintColor: palette.ink,
        tabBarInactiveTintColor: palette.subtle,
        tabBarStyle: { backgroundColor: palette.canvas, borderRightWidth: 0, minWidth: 96, paddingTop: insets.top + 12 },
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
            tabBarIcon: ({ color }) => <Icon name={icon} size={22} color={color as string} />,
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
