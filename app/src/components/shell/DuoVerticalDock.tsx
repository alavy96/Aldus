import { useState, type ReactNode } from 'react';
import { Platform, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppIcon, type AppIconName } from '@/components/ui/icons';
import { resolvePressStateClass } from '@/components/ui';
import { useThemeColors } from '@/components/ui/theme';
import { Pressable, ScrollView, Text, View } from '@/components/ui/tw';
import type { DuoLayoutState } from '@/hooks/useDuoHinge';

export type DuoDockAction = {
  id: string;
  label: string;
  shortLabel?: string;
  icon: AppIconName;
  selected?: boolean;
  disabled?: boolean;
  badge?: number;
  tone?: 'default' | 'accent';
  onPress: () => void;
};

/**
 * Vertical sidebar dock aligned inside the iPhone Duo vertical bar edge,
 * positioned clear of camera/status-pill occlusion regions so tabs or reader
 * actions feel native to Duo without crowding the top bar or bottom edge.
 */
export function DuoVerticalDock({
  duo,
  actions,
  children,
  accessibilityLabel = 'Navigation',
}: {
  duo: DuoLayoutState;
  actions?: DuoDockAction[];
  children?: ReactNode;
  accessibilityLabel?: string;
}) {
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  if (Platform.OS !== 'ios' || !duo.hasVerticalBar) return null;

  const isLeading = duo.verticalBarEdge === 'leading';
  const dockWidth = Math.max(68, Math.round(isLeading ? insets.left : insets.right));

  // Keep buttons strictly clear of any camera/status occlusion region along this vertical edge.
  let topOffset = Math.max(insets.top + 12, windowHeight > windowWidth ? 168 : 118);
  let bottomOffset = Math.max(insets.bottom + 12, 16);

  for (const region of duo.occlusionRegions) {
    const onThisEdge = isLeading
      ? region.x <= dockWidth + 24
      : region.x + region.width >= windowWidth - dockWidth - 24;
    if (!onThisEdge) continue;
    const regionCenterY = region.y + region.height / 2;
    if (regionCenterY < windowHeight * 0.5) {
      topOffset = Math.max(topOffset, Math.ceil(region.y + region.height + 12));
    } else {
      bottomOffset = Math.max(bottomOffset, Math.ceil(windowHeight - region.y + 12));
    }
  }

  return (
    <View
      pointerEvents="box-none"
      accessibilityRole="toolbar"
      accessibilityLabel={accessibilityLabel}
      style={{
        position: 'absolute',
        top: topOffset,
        bottom: bottomOffset,
        width: dockWidth,
        ...(isLeading ? { left: 0 } : { right: 0 }),
      }}
      className="items-center"
    >
      <ScrollView
        showsVerticalScrollIndicator={false}
        bounces={false}
        contentContainerStyle={{
          alignItems: 'center',
          gap: 8,
          paddingVertical: 4,
        }}
      >
        {actions?.map((action) => (
          <DuoDockButton key={action.id} action={action} />
        ))}
        {children}
      </ScrollView>
    </View>
  );
}

function DuoDockButton({ action }: { action: DuoDockAction }) {
  const colors = useThemeColors();
  const [focused, setFocused] = useState(false);
  const [pressed, setPressed] = useState(false);
  const stateClass = resolvePressStateClass({ focused, pressed });
  const isAccent = action.tone === 'accent';
  const iconColor = isAccent
    ? colors.onAccent
    : action.selected
      ? colors.accent
      : colors.ink;
  const pillClass = isAccent
    ? 'bg-accent'
    : action.selected
      ? 'bg-accent-soft border border-accent/30'
      : 'bg-paper border border-line-subtle';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        action.badge ? `${action.label}, ${action.badge} unread updates` : action.label
      }
      accessibilityState={{ selected: action.selected, disabled: action.disabled }}
      disabled={action.disabled}
      onBlur={() => setFocused(false)}
      onFocus={() => setFocused(true)}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      onPress={action.onPress}
      className={`items-center justify-center gap-0.5 ${action.disabled ? 'opacity-40' : ''}`}
    >
      <View
        className={`h-11 w-11 items-center justify-center rounded-full ${pillClass} ${stateClass}`}
      >
        <AppIcon name={action.icon} size={20} color={iconColor} filled={action.selected} />
        {action.badge ? (
          <View className="absolute -right-1 -top-1 h-[18px] min-w-[18px] items-center justify-center rounded-pill border-2 border-canvas bg-accent px-1">
            <Text className="text-[10px] font-sans-bold leading-[12px] text-on-accent">
              {action.badge > 9 ? '9+' : action.badge}
            </Text>
          </View>
        ) : null}
      </View>
      {action.shortLabel ? (
        <Text
          numberOfLines={1}
          className={`max-w-[64px] text-center text-[10px] font-sans-medium ${
            action.selected ? 'text-accent' : 'text-muted'
          }`}
        >
          {action.shortLabel}
        </Text>
      ) : null}
    </Pressable>
  );
}
