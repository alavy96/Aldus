import { useState, type ReactNode } from 'react';
import {
  Platform,
  requireNativeComponent,
  UIManager,
  useWindowDimensions,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppIcon, type AppIconName } from '@/components/ui/icons';
import { resolvePressStateClass } from '@/components/ui';
import { useIsDarkTheme, useThemeColors } from '@/components/ui/theme';
import { Pressable, ScrollView, Text, View } from '@/components/ui/tw';
import type { DuoLayoutState } from '@/hooks/useDuoHinge';

type NativeGlassProps = {
  cornerRadius?: number;
  glassTintColor?: string;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
};

const NativeLiquidGlassView =
  Platform.OS === 'ios' && UIManager.getViewManagerConfig?.('AldusLiquidGlassView') != null
    ? requireNativeComponent<NativeGlassProps>('AldusLiquidGlassView')
    : null;

export type DuoDockAction = {
  id: string;
  label: string;
  shortLabel?: string;
  /** Optional compact text rendered inside the circular button instead of an icon (e.g. "1×"). */
  textLabel?: string;
  icon?: AppIconName;
  selected?: boolean;
  disabled?: boolean;
  badge?: number;
  tone?: 'default' | 'accent';
  onPress: () => void;
};

/**
 * Bottom-anchored icon-only Liquid Glass vertical sidebar dock aligned to the
 * exact center X of the Duo status/cellular pill and clear of occlusion regions.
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
  const dark = useIsDarkTheme();

  if (Platform.OS !== 'ios' || !duo.hasVerticalBar) return null;

  const isLeading = duo.verticalBarEdge === 'leading';
  const dockWidth = Math.max(68, Math.round(isLeading ? insets.left : insets.right));
  const isShortLandscape = windowHeight < 540;

  // Keep buttons strictly clear of any camera/status occlusion region along this vertical edge,
  // and align the dock's horizontal center to match the status/cellular pill center X.
  let topOffset = Math.max(insets.top + 12, windowHeight > windowWidth ? 168 : 114);
  let bottomOffset = isShortLandscape
    ? Math.max(insets.bottom + 8, 12)
    : Math.max(insets.bottom + 28, 36);
  let alignedCenterX: number | null = null;

  for (const region of duo.occlusionRegions) {
    const onThisEdge = isLeading
      ? region.x <= dockWidth + 24
      : region.x + region.width >= windowWidth - dockWidth - 24;
    if (!onThisEdge) continue;
    const regionCenterX = region.x + region.width / 2;
    if (alignedCenterX === null) {
      alignedCenterX = regionCenterX;
    } else {
      alignedCenterX = (alignedCenterX + regionCenterX) / 2;
    }
    const regionCenterY = region.y + region.height / 2;
    if (regionCenterY < windowHeight * 0.5) {
      topOffset = Math.max(topOffset, Math.ceil(region.y + region.height + 10));
    } else {
      bottomOffset = Math.max(bottomOffset, Math.ceil(windowHeight - region.y + 10));
    }
  }

  const primaryActions = actions?.filter((a) => a.tone === 'accent') ?? [];
  const capsuleActions = actions?.filter((a) => a.tone !== 'accent') ?? [];
  const compactItems = capsuleActions.length >= 6 || isShortLandscape;
  const capsuleWidth = Math.min(dockWidth - 14, compactItems ? 56 : 60);
  const capsuleRadius = Math.round(capsuleWidth / 2);
  const rimBorderColor = dark ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.08)';

  // Align horizontal container center to the status/cellular pill center X when reported.
  const defaultCenterX = isLeading ? dockWidth / 2 : windowWidth - dockWidth / 2;
  const targetCenterX = alignedCenterX ?? defaultCenterX;
  const containerLeft = Math.max(
    0,
    Math.min(windowWidth - dockWidth, Math.round(targetCenterX - dockWidth / 2)),
  );

  const capsuleContent = (
    <View className={`items-center px-1.5 ${compactItems ? 'gap-1 py-1.5' : 'gap-1.5 py-2'}`}>
      {capsuleActions.map((action) => (
        <DuoDockButton key={action.id} action={action} compact={compactItems} />
      ))}
      {children}
    </View>
  );

  return (
    <View
      pointerEvents="box-none"
      accessibilityRole="toolbar"
      accessibilityLabel={accessibilityLabel}
      style={{
        position: 'absolute',
        top: topOffset,
        bottom: bottomOffset,
        left: containerLeft,
        width: dockWidth,
      }}
      className="items-center justify-end"
    >
      <ScrollView
        showsVerticalScrollIndicator={false}
        bounces={false}
        style={{ width: dockWidth }}
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: 'flex-end',
          alignItems: 'center',
          gap: compactItems ? 8 : 12,
          paddingVertical: 2,
        }}
      >
        {primaryActions.map((action) => (
          <DuoDockButton key={action.id} action={action} floating />
        ))}
        {capsuleActions.length > 0 || children ? (
          NativeLiquidGlassView ? (
            <NativeLiquidGlassView
              cornerRadius={capsuleRadius}
              style={{
                width: capsuleWidth,
                borderRadius: capsuleRadius,
                borderWidth: 1,
                borderColor: rimBorderColor,
                overflow: 'hidden',
              }}
            >
              {capsuleContent}
            </NativeLiquidGlassView>
          ) : (
            <View
              style={{
                width: capsuleWidth,
                borderRadius: capsuleRadius,
                borderWidth: 1,
                borderColor: rimBorderColor,
              }}
              className="bg-paper/90"
            >
              {capsuleContent}
            </View>
          )
        ) : null}
      </ScrollView>
    </View>
  );
}

function DuoDockButton({
  action,
  floating = false,
  compact = false,
}: {
  action: DuoDockAction;
  floating?: boolean;
  compact?: boolean;
}) {
  const colors = useThemeColors();
  const dark = useIsDarkTheme();
  const [focused, setFocused] = useState(false);
  const [pressed, setPressed] = useState(false);
  const stateClass = resolvePressStateClass({ focused, pressed });
  const isAccent = action.tone === 'accent';
  const iconColor = isAccent ? colors.onAccent : action.selected ? colors.accent : colors.ink;
  const activeBg = isAccent
    ? undefined
    : action.selected
      ? dark
        ? 'rgba(255,255,255,0.16)'
        : 'rgba(0,0,0,0.09)'
      : 'transparent';
  const sizeClass = floating ? 'h-12 w-12' : compact ? 'h-10 w-10' : 'h-12 w-12';
  const iconSize = floating ? 24 : compact ? 21 : 24;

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
      style={activeBg ? { backgroundColor: activeBg } : undefined}
      className={`${sizeClass} items-center justify-center rounded-full ${
        isAccent ? 'bg-accent' : ''
      } ${floating ? 'shadow-sm' : ''} ${action.disabled ? 'opacity-40' : ''} ${stateClass}`}
    >
      {action.textLabel ? (
        <Text
          numberOfLines={1}
          className={`text-xs font-sans-bold ${
            isAccent ? 'text-on-accent' : action.selected ? 'text-accent' : 'text-ink'
          }`}
        >
          {action.textLabel}
        </Text>
      ) : action.icon ? (
        <AppIcon name={action.icon} size={iconSize} color={iconColor} filled={action.selected} />
      ) : null}
      {action.badge ? (
        <View className="absolute right-0.5 top-0.5 h-[18px] min-w-[18px] items-center justify-center rounded-pill border-2 border-canvas bg-accent px-1">
          <Text className="text-[11px] font-sans-bold leading-[12px] text-on-accent">
            {action.badge > 9 ? '9+' : action.badge}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}
