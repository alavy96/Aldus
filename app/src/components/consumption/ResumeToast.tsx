import { useEffect, useState } from 'react';
import { AppIcon } from '@/components/ui/icons';
import { fadeIn, fadeOut } from '@/components/ui/motion';
import { useIsDarkTheme, useThemeColors } from '@/components/ui/theme';
import { AnimatedView, Text, View } from '@/components/ui/tw';
import { hasNativeLiquidGlass, LiquidGlassBackdrop } from '@/components/shell/DuoVerticalDock';

const VISIBLE_MS = 5000;

/**
 * "Resumed from Aldus on iOS", shown briefly under the header and then gone.
 * Uses native iOS 26/27 Liquid Glass on iPhone/Duo for subtle floating depth.
 */
export function ResumeToast({ message }: { message: string }) {
  const colors = useThemeColors();
  const dark = useIsDarkTheme();
  const [dismissedMessage, setDismissedMessage] = useState('');

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setDismissedMessage(message), VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [message]);

  if (!message || dismissedMessage === message) return null;

  const rimColor = dark ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.08)';

  return (
    <AnimatedView
      key={message}
      entering={fadeIn}
      exiting={fadeOut}
      style={{ pointerEvents: 'none' }}
      accessibilityLiveRegion="polite"
      className="absolute inset-x-0 top-2 z-10 items-center"
    >
      <View
        style={{
          borderRadius: 16,
          borderWidth: 1,
          borderColor: rimColor,
          overflow: 'hidden',
        }}
        className={`h-8 flex-row items-center gap-2 px-4 shadow-sm ${
          hasNativeLiquidGlass ? '' : 'bg-paper'
        }`}
      >
        <LiquidGlassBackdrop cornerRadius={16} />
        <AppIcon name="synced" size={14} color={colors.muted} />
        <Text className="text-xs font-sans-medium text-ink">{message}</Text>
      </View>
    </AnimatedView>
  );
}
