import { useEffect, useState, type ReactNode } from 'react';
import {
  Platform,
  requireNativeComponent,
  UIManager,
  useWindowDimensions,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppIcon, type AppIconName } from '@/components/ui/icons';
import { resolvePressStateClass } from '@/components/ui';
import { SPRING_INDICATOR, SPRING_TACTILE } from '@/components/ui/motion';
import { useIsDarkTheme, useThemeColors } from '@/components/ui/theme';
import { Pressable, ScrollView, Text, View } from '@/components/ui/tw';
import { triggerDuoHaptic, type DuoLayoutState } from '@/hooks/useDuoHinge';

type NativeGlassProps = {
  cornerRadius?: number;
  glassTintColor?: string;
  pointerEvents?: 'none' | 'auto' | 'box-none' | 'box-only';
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
};

const NativeLiquidGlassView =
  Platform.OS === 'ios' && UIManager.getViewManagerConfig?.('AldusLiquidGlassView') != null
    ? requireNativeComponent<NativeGlassProps>('AldusLiquidGlassView')
    : null;

/** Leaf `pointerEvents="none"` native iOS 26/27 Liquid Glass backdrop for floating pills. */
export function LiquidGlassBackdrop({ cornerRadius }: { cornerRadius: number }) {
  if (!NativeLiquidGlassView) return null;
  return (
    <NativeLiquidGlassView
      pointerEvents="none"
      cornerRadius={cornerRadius}
      style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }}
    />
  );
}

export const hasNativeLiquidGlass = Boolean(NativeLiquidGlassView);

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

  const isLeading = duo.verticalBarEdge === 'leading';
  const dockWidth = Math.max(68, Math.round(isLeading ? insets.left : insets.right));
  const isShortLandscape = windowHeight < 540;

  // Keep buttons strictly clear of any camera/status/Live Activity occlusion region along
  // this vertical edge, and align horizontal center to match the status/cellular pill center X.
  let topOffset = Math.max(insets.top + 12, windowHeight <= 700 ? 196 : 190);
  let bottomOffset = isShortLandscape
    ? Math.max(insets.bottom + 8, 12)
    : Math.max(insets.bottom + 24, 28);
  let alignedCenterX: number | null = null;

  for (const region of duo.occlusionRegions) {
    const onThisEdge = isLeading
      ? region.x <= dockWidth + 24
      : region.x + region.width >= windowWidth - dockWidth - 24;
    if (!onThisEdge) continue;
    const regionCenterX = region.x + region.width / 2;
    alignedCenterX = alignedCenterX === null ? regionCenterX : (alignedCenterX + regionCenterX) / 2;
    const regionCenterY = region.y + region.height / 2;
    if (regionCenterY < windowHeight * 0.5) {
      topOffset = Math.max(topOffset, Math.ceil(region.y + region.height + 12));
    } else {
      bottomOffset = Math.max(bottomOffset, Math.ceil(windowHeight - region.y + 12));
    }
  }

  const primaryActions = actions?.filter((a) => a.tone === 'accent') ?? [];
  const capsuleActions = actions?.filter((a) => a.tone !== 'accent') ?? [];
  const availableHeight = Math.max(180, windowHeight - topOffset - bottomOffset);
  const compactItems = capsuleActions.length >= 6 || isShortLandscape;
  let floatingSize = 48;
  let primaryGap = compactItems ? 8 : 12;
  let itemSize = compactItems ? 40 : 48;
  let itemGap = compactItems ? 4 : 6;
  let padY = compactItems ? 6 : 8;

  const primaryBlockHeight =
    primaryActions.length > 0 ? primaryActions.length * (floatingSize + primaryGap) : 0;
  let capsuleBudget = availableHeight - primaryBlockHeight - 6;
  const neededCapsuleHeight =
    capsuleActions.length > 0
      ? capsuleActions.length * itemSize + (capsuleActions.length - 1) * itemGap + padY * 2
      : 0;

  if (capsuleActions.length > 0 && neededCapsuleHeight > capsuleBudget) {
    floatingSize = 44;
    primaryGap = 6;
    itemGap = 2;
    padY = 5;
    const nextPrimaryHeight =
      primaryActions.length > 0 ? primaryActions.length * (floatingSize + primaryGap) : 0;
    capsuleBudget = availableHeight - nextPrimaryHeight - 4;
    const fitted = Math.floor(
      (capsuleBudget - padY * 2 - (capsuleActions.length - 1) * itemGap) / capsuleActions.length,
    );
    itemSize = Math.max(34, Math.min(itemSize, fitted));
  }

  const capsuleWidth = Math.min(dockWidth - 14, Math.max(itemSize + 14, compactItems ? 54 : 60));
  const capsuleRadius = Math.round(capsuleWidth / 2);
  const rimBorderColor = dark ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.08)';
  const activeIndicatorBg = dark ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.09)';

  const selectedIndex = capsuleActions.findIndex((a) => a.selected);
  const selectedId = selectedIndex >= 0 ? capsuleActions[selectedIndex].id : null;
  const [itemLayouts, setItemLayouts] = useState<Record<string, { y: number; height: number }>>({});
  const selectedLayout = selectedId ? itemLayouts[selectedId] : undefined;
  const indicatorY = useSharedValue(
    selectedLayout ? selectedLayout.y : selectedIndex >= 0 ? padY + selectedIndex * (itemSize + itemGap) : 0,
  );
  const indicatorOpacity = useSharedValue(selectedLayout ? 1 : 0);

  useEffect(() => {
    if (selectedLayout) {
      indicatorY.set(withSpring(selectedLayout.y, SPRING_INDICATOR));
      indicatorOpacity.set(withSpring(1, SPRING_INDICATOR));
    } else if (selectedIndex >= 0) {
      const fallbackY = padY + selectedIndex * (itemSize + itemGap);
      indicatorY.set(withSpring(fallbackY, SPRING_INDICATOR));
      indicatorOpacity.set(withSpring(1, SPRING_INDICATOR));
    } else {
      indicatorOpacity.set(withSpring(0, SPRING_INDICATOR));
    }
  }, [selectedLayout, selectedIndex, padY, itemSize, itemGap, indicatorY, indicatorOpacity]);

  const indicatorStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: indicatorY.get() }],
    opacity: indicatorOpacity.get(),
  }));

  if (Platform.OS !== 'ios' || !duo.hasVerticalBar) return null;

  const defaultCenterX = isLeading ? dockWidth / 2 : windowWidth - dockWidth / 2;
  const targetCenterX = alignedCenterX ?? defaultCenterX;
  const containerLeft = Math.max(
    4,
    Math.min(windowWidth - dockWidth - 4, Math.round(targetCenterX - dockWidth / 2)),
  );

  const capsuleContent = (
    <View
      className="items-center"
      style={{ paddingHorizontal: 6, paddingVertical: padY, gap: itemGap }}
    >
      <Animated.View
        pointerEvents="none"
        style={[
          {
            position: 'absolute',
            top: 0,
            width: itemSize,
            height: itemSize,
            borderRadius: itemSize / 2,
            backgroundColor: activeIndicatorBg,
          },
          indicatorStyle,
        ]}
      />
      {capsuleActions.map((action) => (
        <View
          key={action.id}
          onLayout={(event) => {
            const { y, height } = event.nativeEvent.layout;
            setItemLayouts((prev) => {
              const cur = prev[action.id];
              if (cur && Math.abs(cur.y - y) < 0.5 && Math.abs(cur.height - height) < 0.5) {
                return prev;
              }
              return { ...prev, [action.id]: { y, height } };
            });
          }}
        >
          <DuoDockButton action={action} compact={compactItems} size={itemSize} />
        </View>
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
          gap: primaryGap,
          paddingVertical: 2,
        }}
      >
        {primaryActions.map((action) => (
          <DuoDockButton key={action.id} action={action} floating size={floatingSize} />
        ))}
        {capsuleActions.length > 0 || children ? (
          <View
            style={{
              width: capsuleWidth,
              borderRadius: capsuleRadius,
              borderWidth: 1,
              borderColor: rimBorderColor,
              overflow: 'hidden',
            }}
            className={NativeLiquidGlassView ? undefined : 'bg-paper/90'}
          >
            <LiquidGlassBackdrop cornerRadius={capsuleRadius} />
            {capsuleContent}
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

function DuoDockButton({
  action,
  floating = false,
  compact = false,
  size,
}: {
  action: DuoDockAction;
  floating?: boolean;
  compact?: boolean;
  size?: number;
}) {
  const colors = useThemeColors();
  const [focused, setFocused] = useState(false);
  const [pressed, setPressed] = useState(false);
  const scale = useSharedValue(1);
  const stateClass = resolvePressStateClass({ focused, pressed });
  const isAccent = action.tone === 'accent';
  const iconColor = isAccent ? colors.onAccent : action.selected ? colors.accent : colors.ink;
  const pxSize = size ?? (floating ? 48 : compact ? 40 : 48);
  const iconSize = floating ? 24 : compact ? 21 : 24;

  const pressStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }],
  }));

  return (
    <Animated.View style={pressStyle}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          action.badge ? `${action.label}, ${action.badge} unread updates` : action.label
        }
        accessibilityState={{ selected: action.selected, disabled: action.disabled }}
        disabled={action.disabled}
        onBlur={() => setFocused(false)}
        onFocus={() => setFocused(true)}
        onPressIn={() => {
          setPressed(true);
          scale.set(withSpring(0.93, SPRING_TACTILE));
        }}
        onPressOut={() => {
          setPressed(false);
          scale.set(withSpring(1, SPRING_TACTILE));
        }}
        onPress={() => {
          triggerDuoHaptic(floating ? 'medium' : 'light');
          action.onPress();
        }}
        style={{ width: pxSize, height: pxSize, borderRadius: pxSize / 2 }}
        className={`items-center justify-center rounded-full ${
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
    </Animated.View>
  );
}
