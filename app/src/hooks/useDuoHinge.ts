import { useEffect, useState } from 'react';
import { NativeEventEmitter, NativeModules, Platform, useWindowDimensions } from 'react-native';

export type DuoHingeStatus = 'unknown' | 'closed' | 'partiallyOpen' | 'fullyOpen';
export type DuoVerticalBarEdge = 'unspecified' | 'leading' | 'trailing';

export type DuoRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type DuoCreaseRect = DuoRect;

export type DuoHingeState = {
  isFoldableIPhone: boolean;
  hingeStatus: DuoHingeStatus;
  angle: number;
  creaseRect: DuoCreaseRect | null;
  verticalBarEdge: DuoVerticalBarEdge;
  occlusionRegions: DuoRect[];
};

export type DuoLayoutState = DuoHingeState & {
  /** True when iOS reports an active Duo vertical bar edge (leading or trailing). */
  hasVerticalBar: boolean;
  /** Partially open with a vertical hinge (holding like a real paperback). */
  isBookPosture: boolean;
  /** Unfolded or half-open book posture wide enough for a two-page book spread. */
  isTwoPageSpread: boolean;
  /** Partially open with a horizontal hinge (top half = content, bottom half = controls). */
  isTabletop: boolean;
  /** Vertical split position (in points) for tabletop mode, aligned to the crease when known. */
  tabletopTopHeight: number;
  /** Extra horizontal padding (in points) to keep content clear of a vertical center crease. */
  creaseGutterWidth: number;
};

const DEFAULT_STATE: DuoHingeState = {
  isFoldableIPhone: false,
  hingeStatus: 'unknown',
  angle: 0,
  creaseRect: null,
  verticalBarEdge: 'unspecified',
  occlusionRegions: [],
};

// Keep the most recent native Duo state across route mounts so screens like
// EPUBReader initialize with the real posture synchronously on first render.
let cachedHingeState: DuoHingeState = DEFAULT_STATE;

/** Lightweight native UIImpactFeedbackGenerator haptic without extra pods. */
export function triggerDuoHaptic(style: 'light' | 'medium' | 'heavy' = 'light') {
  if (Platform.OS !== 'ios') return;
  const nativeModule = NativeModules.AldusDuoHinge as
    | { triggerHaptic?: (s: string) => void }
    | undefined;
  nativeModule?.triggerHaptic?.(style);
}

function parseRect(raw: unknown): DuoRect | null {
  if (!raw || typeof raw !== 'object') return null;
  const c = raw as Record<string, unknown>;
  if (
    typeof c.x === 'number' &&
    typeof c.y === 'number' &&
    typeof c.width === 'number' &&
    typeof c.height === 'number' &&
    c.width > 0 &&
    c.height > 0
  ) {
    return { x: c.x, y: c.y, width: c.width, height: c.height };
  }
  return null;
}

function parseHingePayload(raw: unknown): DuoHingeState {
  if (!raw || typeof raw !== 'object') return DEFAULT_STATE;
  const obj = raw as Record<string, unknown>;
  const status = obj.hingeStatus;
  const hingeStatus: DuoHingeStatus =
    status === 'closed' || status === 'partiallyOpen' || status === 'fullyOpen' ? status : 'unknown';
  const rawEdge = obj.verticalBarEdge;
  const verticalBarEdge: DuoVerticalBarEdge =
    rawEdge === 'leading' || rawEdge === 'trailing' ? rawEdge : 'unspecified';
  const creaseRect = parseRect(obj.creaseRect);
  const occlusionRegions: DuoRect[] = Array.isArray(obj.occlusionRegions)
    ? obj.occlusionRegions.map(parseRect).filter((r): r is DuoRect => r !== null)
    : [];
  return {
    isFoldableIPhone: Boolean(obj.isFoldableIPhone),
    hingeStatus,
    angle: typeof obj.angle === 'number' ? obj.angle : 0,
    creaseRect,
    verticalBarEdge,
    occlusionRegions,
  };
}

export function useDuoHinge(): DuoLayoutState {
  const { width, height } = useWindowDimensions();
  const [hinge, setHinge] = useState<DuoHingeState>(cachedHingeState);

  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    const nativeModule = NativeModules.AldusDuoHinge as
      | { getState?: () => Promise<unknown> }
      | undefined;
    if (!nativeModule) return;

    let active = true;
    nativeModule
      .getState?.()
      .then((state) => {
        const parsed = parseHingePayload(state);
        cachedHingeState = parsed;
        if (active) setHinge(parsed);
      })
      .catch(() => {});

    const emitter = new NativeEventEmitter(NativeModules.AldusDuoHinge);
    const sub = emitter.addListener('onHingeChange', (payload: unknown) => {
      const parsed = parseHingePayload(payload);
      cachedHingeState = parsed;
      if (active) setHinge(parsed);
    });

    return () => {
      active = false;
      sub.remove();
    };
  }, []);

  const hasVerticalBar = hinge.verticalBarEdge !== 'unspecified';
  const isDuoDevice = hinge.isFoldableIPhone || hasVerticalBar;
  const hasHorizontalCrease =
    hinge.creaseRect !== null && hinge.creaseRect.width > hinge.creaseRect.height;
  const hasVerticalCrease =
    hinge.creaseRect !== null && hinge.creaseRect.height >= hinge.creaseRect.width;

  // Split partiallyOpen into vertical-hinge book posture vs horizontal-hinge tabletop posture.
  const isBookPosture =
    isDuoDevice &&
    hinge.hingeStatus === 'partiallyOpen' &&
    (hasVerticalCrease || (!hasHorizontalCrease && width >= height));

  const isTabletop =
    isDuoDevice &&
    hinge.hingeStatus === 'partiallyOpen' &&
    !isBookPosture &&
    (hasHorizontalCrease || height > width);

  const isTwoPageSpread =
    isDuoDevice &&
    hinge.hingeStatus !== 'closed' &&
    !isTabletop &&
    width >= height &&
    (hinge.hingeStatus === 'fullyOpen' || isBookPosture || width >= 700) &&
    width >= 540;

  // Align tabletop split to the OS-reported horizontal division region when available; else 50%.
  const tabletopTopHeight =
    isTabletop && hasHorizontalCrease && hinge.creaseRect
      ? Math.max(160, Math.min(height - 180, hinge.creaseRect.y))
      : Math.round(height * 0.5);

  const creaseGutterWidth =
    isTwoPageSpread && hasVerticalCrease && hinge.creaseRect
      ? Math.max(24, Math.round(hinge.creaseRect.width))
      : isTwoPageSpread
        ? 28
        : 0;

  return {
    ...hinge,
    isFoldableIPhone: isDuoDevice,
    hasVerticalBar,
    isBookPosture,
    isTwoPageSpread,
    isTabletop,
    tabletopTopHeight,
    creaseGutterWidth,
  };
}
