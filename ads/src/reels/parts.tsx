import type React from 'react';
import { CARD_H, CARD_Y, DEVICE_W } from '../device';
import { POPPINS } from '../fonts';
import { COUNTRY_LIST, SHEET } from '../geometry';
import { EndCard } from '../layers/EndCard';
import { Phone } from '../layers/Phone';
import { CAST, type AdName, type MatchedName } from '../names';
import { type PhoneScene, type ScreenStack, type Tap, easeInOutCubic } from '../scene';
import { HEADLINE_COLOR } from '../theme';

export const REEL = { width: 1080, height: 1920, fps: 30 } as const;

/**
 * Instagram draws the username, caption and buttons over the bottom of an
 * organic Reel and the header over the top, so words and the parts of the
 * phone that matter stay between these lines (px).
 */
export const SAFE = { top: 220, bottom: 1500 } as const;

const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
/** 0 → 1 between two frames, eased. */
export const ramp = (frame: number, from: number, to: number, ease = easeInOutCubic): number =>
  ease(clamp01((frame - from) / (to - from)));

export const easeOutBack = (t: number): number => {
  const c1 = 1.4;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

/** A tap lasting ten frames from `start`, or null outside it. */
export const tapAt = (frame: number, start: number, x: number, y: number): Tap | null => {
  const t = (frame - start) / 10;
  return t < 0 || t > 1 ? null : { x, y, progress: t };
};

/** Where the card's RANK / TREND row sits, in screen points: tapping it opens the sheet. */
export const CARD_STATS_TAP = { x: DEVICE_W / 2, y: CARD_Y + CARD_H - 44 } as const;

/** Centre of the sheet's "Popularity in" row, in screen points, with the sheet fully up. */
export const countryRowCentre = (scroll: number) => ({
  x: DEVICE_W - SHEET.paddingX - 70,
  y: SHEET.top + SHEET.contentTop - scroll + SHEET.tabs.y + SHEET.tabs.h / 2,
});

/** Centre of row `i` in the open country list, in screen points. */
export const countryOptionCentre = (i: number) => ({
  x: DEVICE_W / 2,
  y: COUNTRY_LIST.top + COUNTRY_LIST.firstRow + i * (COUNTRY_LIST.rowH + COUNTRY_LIST.rowGap) + COUNTRY_LIST.rowH / 2,
});

/** The app's phone, placed by the reel rather than by the ad's storyboard. */
export const ReelPhone: React.FC<{
  y: number;
  scale: number;
  x?: number;
  stack: ScreenStack;
  tap?: Tap | null;
  theme?: PhoneScene['theme'];
  /** The name the popularity sheet shows. */
  sheetName?: MatchedName;
}> = ({ y, scale, x = 0, stack, tap = null, theme = 'mint', sheetName }) => (
  <Phone
    scene={{ id: 'A', theme, x, y, scale, stack, tap, confetti: null }}
    frameWidth={REEL.width}
    cast={sheetName ? { ...CAST, esme: sheetName } : CAST}
  />
);

/** An Explore screen with one card up front and, optionally, one waiting. */
export const exploreStack = (
  front: AdName | null,
  x: number,
  back: AdName | null,
  likedCount: number,
): ScreenStack => ({
  base: {
    kind: 'explore',
    front: front ? { name: front, x } : null,
    back,
    likedCount,
    matched: front ?? CAST.esme,
    celebration: 0,
  },
  pushed: null,
  push: 0,
  sheet: null,
  sheetProgress: 0,
});

/** A centred Poppins line in the App Store green, the look of every post title. */
export const ReelTitle: React.FC<{
  children: React.ReactNode;
  top: number;
  size?: number;
  opacity?: number;
  rise?: number;
}> = ({ children, top, size = 76, opacity = 1, rise = 0 }) => (
  <div
    style={{
      position: 'absolute',
      top,
      left: 72,
      right: 72,
      textAlign: 'center',
      fontFamily: POPPINS,
      fontWeight: 600,
      fontSize: size,
      lineHeight: 1.12,
      letterSpacing: -1,
      color: HEADLINE_COLOR,
      textWrap: 'balance',
      opacity,
      transform: `translateY(${rise}px)`,
    }}
  >
    {children}
  </div>
);

/**
 * The ads' end card (wordmark folding into the icon, App Store badge, in-app
 * purchases line), started at `start` and held once it lands.
 */
export const ReelEndCard: React.FC<{ frame: number; start: number }> = ({ frame, start }) => {
  if (frame < start) return null;
  // END_CARD_FRAMES is 66; the phases finish by 0.62, so run it over 70 and hold.
  const progress = Math.min(1, (frame - start) / 70);
  return <EndCard progress={progress} scale={1} finePrintBottom={680} />;
};
