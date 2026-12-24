import { useEffect, useState } from 'react';
import { NativeEventEmitter, NativeModules, Platform, useWindowDimensions } from 'react-native';

export type DuoHingeStatus = 'unknown' | 'closed' | 'partiallyOpen' | 'fullyOpen';

export type DuoCreaseRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type DuoHingeState = {
  isFoldableIPhone: boolean;
  hingeStatus: DuoHingeStatus;
  angle: number;
  creaseRect: DuoCreaseRect | null;
};

export type DuoLayoutState = DuoHingeState & {
  /** Unfolded foldable iPhone wide enough for a two-page book spread. */
  isTwoPageSpread: boolean;
  /** Partially open portrait tabletop posture (top half = content, bottom half = controls). */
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
};

function parseHingePayload(raw: unknown): DuoHingeState {
  if (!raw || typeof raw !== 'object') return DEFAULT_STATE;
  const obj = raw as Record<string, unknown>;
  const status = obj.hingeStatus;
  const hingeStatus: DuoHingeStatus =
    status === 'closed' || status === 'partiallyOpen' || status === 'fullyOpen' ? status : 'unknown';
  const rawCrease = obj.creaseRect;
  let creaseRect: DuoCreaseRect | null = null;
  if (rawCrease && typeof rawCrease === 'object') {
    const c = rawCrease as Record<string, unknown>;
    if (
      typeof c.x === 'number' &&
      typeof c.y === 'number' &&
      typeof c.width === 'number' &&
      typeof c.height === 'number' &&
      c.width > 0 &&
      c.height > 0
    ) {
      creaseRect = { x: c.x, y: c.y, width: c.width, height: c.height };
    }
  }
  return {
    isFoldableIPhone: Boolean(obj.isFoldableIPhone),
    hingeStatus,
    angle: typeof obj.angle === 'number' ? obj.angle : 0,
    creaseRect,
  };
}

export function useDuoHinge(): DuoLayoutState {
  const { width, height } = useWindowDimensions();
  const [hinge, setHinge] = useState<DuoHingeState>(DEFAULT_STATE);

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
        if (active) setHinge(parseHingePayload(state));
      })
      .catch(() => {});

    const emitter = new NativeEventEmitter(NativeModules.AldusDuoHinge);
    const sub = emitter.addListener('onHingeChange', (payload: unknown) => {
      if (active) setHinge(parseHingePayload(payload));
    });

    return () => {
      active = false;
      sub.remove();
    };
  }, []);

  const isPortrait = height > width;
  const isTabletop = hinge.isFoldableIPhone && hinge.hingeStatus === 'partiallyOpen' && isPortrait;
  const isTwoPageSpread =
    hinge.isFoldableIPhone && hinge.hingeStatus === 'fullyOpen' && !isTabletop && width >= 600;

  // Align tabletop split to the OS-reported horizontal division region when available; else 50%.
  const hasHorizontalCrease =
    hinge.creaseRect !== null && hinge.creaseRect.width > hinge.creaseRect.height;
  const tabletopTopHeight =
    isTabletop && hasHorizontalCrease && hinge.creaseRect
      ? Math.max(160, Math.min(height - 180, hinge.creaseRect.y))
      : Math.round(height * 0.5);

  const hasVerticalCrease =
    hinge.creaseRect !== null && hinge.creaseRect.height >= hinge.creaseRect.width;
  const creaseGutterWidth =
    isTwoPageSpread && hasVerticalCrease && hinge.creaseRect
      ? Math.max(24, Math.round(hinge.creaseRect.width))
      : isTwoPageSpread
        ? 28
        : 0;

  return {
    ...hinge,
    isTwoPageSpread,
    isTabletop,
    tabletopTopHeight,
    creaseGutterWidth,
  };
}
