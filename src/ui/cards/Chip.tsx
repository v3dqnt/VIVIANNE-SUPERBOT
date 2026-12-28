import { Pressable } from 'react-native';

import { Icon, type IconName } from '../Icon';
import { T, usePalette } from '../kit';

/** A small button among others, as tall as a finger needs. `on`: the one that is chosen. */
export function Chip({ label, icon, on, disabled, spoken, onPress }: { label: string; icon?: IconName; on?: boolean; disabled?: boolean; /** What it does, when its word alone does not say. */ spoken?: string; onPress: () => void }) {
  const palette = usePalette();
  const color = on ? palette.canvas : palette.ink;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={spoken}
      accessibilityState={{ disabled: !!disabled, selected: on }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({ minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 16, borderRadius: 16, backgroundColor: on ? palette.ink : palette.surface3, opacity: disabled ? 0.45 : pressed ? 0.8 : 1 })}
    >
      {icon && <Icon name={icon} size={18} color={color} />}
      <T type="small" style={{ fontFamily: 'GeneralSans-Regular', color }}>
        {label}
      </T>
    </Pressable>
  );
}
