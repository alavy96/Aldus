/**
 * Shared motion vocabulary for Aldus — mirrors how `theme.ts` centralizes
 * color tokens. A small, fixed set of durations, easing, and Reanimated
 * presets, reused everywhere instead of each screen hand-tuning its own
 * curve. All entrance/exit presets carry `reduceMotion(ReduceMotion.System)`
 * so they automatically resolve to an instant transition when the OS/browser
 * reduced-motion setting is on — no separate per-screen check needed.
 */
import {
  Easing,
  FadeIn,
  FadeInDown,
  FadeOut,
  LinearTransition,
  ZoomIn,
  ZoomOut,
  ReduceMotion,
  SlideInDown,
  SlideOutDown,
} from 'react-native-reanimated';

/** Quick UI feedback: sheet dismissal, small state changes. */
export const DURATION_QUICK = 140;
/** Standard content transitions: fades, passage changes, list entrances. */
export const DURATION_STANDARD = 180;

/** Crisp tactile press-in spring (dock buttons, cards, controls). */
export const SPRING_TACTILE = {
  damping: 20,
  stiffness: 420,
  mass: 0.7,
  reduceMotion: ReduceMotion.System,
} as const;

/** Smooth interruptible spring for sliding active indicators / pills. */
export const SPRING_INDICATOR = {
  damping: 24,
  stiffness: 360,
  mass: 0.8,
  reduceMotion: ReduceMotion.System,
} as const;

/** The one "settling into place" ease-out curve used app-wide. */
export const EASE_STANDARD = Easing.bezier(0.22, 1, 0.36, 1);

/** Content fading into view — Read Along passages, section reveals, … */
export const fadeIn = FadeIn.duration(DURATION_STANDARD)
  .easing(EASE_STANDARD)
  .reduceMotion(ReduceMotion.System);

/** Bottom sheets and slide-up panels entering/exiting with interruptible spring physics. */
export const sheetEnter = SlideInDown.springify()
  .damping(26)
  .stiffness(320)
  .mass(0.8)
  .reduceMotion(ReduceMotion.System);
export const sheetExit = SlideOutDown.duration(170)
  .easing(EASE_STANDARD)
  .reduceMotion(ReduceMotion.System);

/**
 * Staggered spring entrance for list/grid items. Kept snappy (<=200ms feel)
 * with tight stagger so long lists settle immediately.
 */
export function listItemEnter(index: number) {
  return FadeInDown.springify()
    .damping(24)
    .stiffness(320)
    .mass(0.75)
    .delay(Math.min(index, 6) * 28)
    .reduceMotion(ReduceMotion.System);
}

/** Page sections that follow a hero: a crisp fade with light stagger. */
export function sectionFade(index: number) {
  return FadeIn.duration(190)
    .delay(Math.min(index, 4) * 35)
    .easing(EASE_STANDARD)
    .reduceMotion(ReduceMotion.System);
}

/** A whole section of a page arriving (Home's shelves, spotlight, greeting), snappily. */
export function sectionEnter(index: number) {
  return FadeInDown.springify()
    .damping(25)
    .stiffness(300)
    .mass(0.8)
    .delay(Math.min(index, 4) * 45)
    .reduceMotion(ReduceMotion.System);
}

/** Content leaving without a slide — the counterpart to `fadeIn`. */
export const fadeOut = FadeOut.duration(DURATION_QUICK).reduceMotion(ReduceMotion.System);

/**
 * A view moving or resizing because its siblings changed (a cover shrinking
 * to make room for text, then growing back). An ease-in-out rather than the
 * app's usual fast-start ease-out: that curve is right for something
 * appearing, but on a large move it lurches and then crawls.
 */
export const layoutShift = LinearTransition.duration(380)
  .easing(Easing.bezier(0.4, 0, 0.2, 1))
  .reduceMotion(ReduceMotion.System);

/**
 * Text that has to change size or alignment can't glide (it would reflow
 * every frame), so it fades out quickly and the new version fades in as the
 * moving parts settle.
 */
export const textSwapExit = FadeOut.duration(100).reduceMotion(ReduceMotion.System);
export const textSwapEnter = FadeIn.duration(220)
  .delay(160)
  .easing(EASE_STANDARD)
  .reduceMotion(ReduceMotion.System);

/**
 * A line of read-along text arriving: it rises a little as it fades in.
 * `rank` is its distance from the phrase being read (0 = that phrase), so the
 * text settles outward from where the eye already is. Capped so a long
 * window still lands quickly.
 */
export function phraseEnter(rank: number) {
  return FadeInDown.duration(340)
    .delay(240 + Math.min(rank, 4) * 80)
    .easing(EASE_STANDARD)
    .reduceMotion(ReduceMotion.System);
}

/** Something opening in place (a timeline, a settings panel): it drops in a few pixels as it fades. */
export const reveal = FadeInDown.duration(240)
  .easing(EASE_STANDARD)
  .reduceMotion(ReduceMotion.System);
export const revealExit = FadeOut.duration(140).reduceMotion(ReduceMotion.System);

/** A small marker landing with a bit of spring (an unread dot, a starred library). */
export const popIn = ZoomIn.springify()
  .damping(14)
  .stiffness(220)
  .reduceMotion(ReduceMotion.System);
export const popOut = ZoomOut.duration(120).reduceMotion(ReduceMotion.System);
