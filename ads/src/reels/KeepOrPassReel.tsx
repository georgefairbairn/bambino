import type React from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { getSwipeX } from '../card-visuals';
import { POPPINS, SANS } from '../fonts';
import { Backdrop } from '../layers/Backdrop';
import { easeInCubic, easeOutCubic } from '../scene';
import { HEADLINE_COLOR, TEXT } from '../theme';
import { COMEBACKS, LATEST_YEAR } from './data';
import { ReelEndCard, ReelPhone, ReelTitle, SAFE, exploreStack, ramp } from './parts';

/**
 * Option C, "Keep or pass?": five names that were in the US top 100 in 1920
 * and are back there now, swiped one by one in the app, each with its then
 * and now rank. Ends on a question for the comments. Frame 0 is the hook.
 */
const FIRST_SWIPE = 124;
const BEAT = 52;
const SWIPE = 12;
const swipeStart = (i: number) => FIRST_SWIPE + i * BEAT;
const LAST_SWIPE_END = swipeStart(COMEBACKS.length - 1) + SWIPE;

const T = {
  hookOut: [58, 76],
  header: [70, 88],
  phoneIn: [72, 100],
  phoneOut: [LAST_SWIPE_END + 2, LAST_SWIPE_END + 24],
  ask: [LAST_SWIPE_END + 26, LAST_SWIPE_END + 44],
  askOut: [LAST_SWIPE_END + 92, LAST_SWIPE_END + 106],
} as const;
const END = LAST_SWIPE_END + 104;
export const KEEP_OR_PASS_FRAMES = END + 74;

const PHONE = { scale: 1.45, top: 560 } as const;

export const KeepOrPassReel: React.FC = () => {
  const frame = useCurrentFrame();
  const hookOut = ramp(frame, T.hookOut[0], T.hookOut[1]);
  const header = ramp(frame, T.header[0], T.header[1], easeOutCubic) * (1 - ramp(frame, T.phoneOut[0], T.phoneOut[0] + 12));

  // Which card is up front, and how far through its swipe.
  const index = Math.min(
    COMEBACKS.length,
    COMEBACKS.findIndex((_, i) => frame < swipeStart(i) + SWIPE) === -1
      ? COMEBACKS.length
      : COMEBACKS.findIndex((_, i) => frame < swipeStart(i) + SWIPE),
  );
  const current = COMEBACKS[index];
  const next = COMEBACKS[index + 1];
  const t = current ? (frame - swipeStart(index)) / SWIPE : 0;
  const x = current && t > 0 ? getSwipeX(t, current.kept ? 1 : -1) : 0;
  const liked = 3 + COMEBACKS.slice(0, index).filter((c) => c.kept).length;
  const phoneY =
    1980 -
    (1980 - PHONE.top) * ramp(frame, T.phoneIn[0], T.phoneIn[1], easeOutCubic) +
    (1980 - PHONE.top) * ramp(frame, T.phoneOut[0], T.phoneOut[1], easeInCubic);

  // The then-and-now line follows the card up front, crossfading as it changes.
  const shown = COMEBACKS[Math.min(index, COMEBACKS.length - 1)]!;
  const sinceSwap = index === 0 ? 99 : frame - (swipeStart(index - 1) + SWIPE);
  const statIn = Math.min(1, sinceSwap / 8);
  const ask = ramp(frame, T.ask[0], T.ask[1], easeOutCubic) * (1 - ramp(frame, T.askOut[0], T.askOut[1]));

  return (
    <AbsoluteFill style={{ overflow: 'hidden' }}>
      <Backdrop />

      {/* Hook: legible on frame 0. */}
      {hookOut < 1 && (
        <AbsoluteFill
          style={{
            alignItems: 'center',
            justifyContent: 'center',
            padding: '0 80px',
            opacity: 1 - hookOut,
            transform: `translateY(${-hookOut * 140}px)`,
          }}
        >
          <div
            style={{
              fontFamily: POPPINS,
              fontWeight: 600,
              fontSize: 96,
              lineHeight: 1.1,
              letterSpacing: -1,
              color: HEADLINE_COLOR,
              textAlign: 'center',
              textWrap: 'balance',
            }}
          >
            Popular in 1920, popular again now
          </div>
          <div
            style={{
              marginTop: 40,
              fontFamily: SANS,
              fontSize: 40,
              lineHeight: 1.35,
              color: TEXT.secondary,
              textAlign: 'center',
              textWrap: 'balance',
            }}
          >
            Five names in the US top 100 in 1920, and again in 2025
          </div>
        </AbsoluteFill>
      )}

      {header > 0 && (
        <>
          <ReelTitle top={SAFE.top} size={84} opacity={header} rise={(1 - header) * 24}>
            Keep or pass?
          </ReelTitle>
          <div
            style={{
              position: 'absolute',
              top: SAFE.top + 118,
              left: 0,
              right: 0,
              textAlign: 'center',
              fontFamily: SANS,
              fontWeight: 600,
              fontSize: 40,
              color: TEXT.secondary,
              opacity: header * statIn,
            }}
          >
            US rank: #{shown.in1920} in 1920, #{shown.name.rank} in {LATEST_YEAR}
          </div>
        </>
      )}

      {frame >= T.phoneIn[0] && frame < T.phoneOut[1] && (
        <ReelPhone
          y={phoneY}
          scale={PHONE.scale}
          stack={exploreStack(current?.name ?? null, x, next?.name ?? null, liked)}
        />
      )}

      {ask > 0 && (
        <ReelTitle top={760} size={92} opacity={ask} rise={(1 - ask) * 30}>
          Which would you keep?
        </ReelTitle>
      )}

      <ReelEndCard frame={frame} start={END} />
    </AbsoluteFill>
  );
};
