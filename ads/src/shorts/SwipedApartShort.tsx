import type React from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { getSwipeX } from '../card-visuals';
import { POPPINS, SANS } from '../fonts';
import { Phone } from '../layers/Phone';
import { Backdrop } from '../layers/Backdrop';
import { CAST, type AdName } from '../names';
import { exploreStack, ramp, ReelEndCard, REEL } from '../reels/parts';
import { easeInCubic, easeOutCubic } from '../scene';
import { HEADLINE_COLOR, TEXT } from '../theme';
import { SHORT_NAMES } from './data';
import { Effect, MusicBed, NameVoice, SHORT_SAFE, ShortHook } from './parts';

/**
 * Style B, "We swiped separately": two phones side by side, the same names
 * on each, swiped differently, until both keep the same one and it's a match.
 */
const ROUNDS: readonly { name: AdName; me: boolean; partner: boolean }[] = [
  { name: SHORT_NAMES.margot, me: true, partner: false },
  { name: SHORT_NAMES.arlo, me: false, partner: true },
  { name: SHORT_NAMES.eloise, me: true, partner: false },
  { name: SHORT_NAMES.theodore, me: true, partner: true },
];
const MATCH = SHORT_NAMES.theodore;

const HOOK_OUT = 62;
const PHONE_IN = [60, 88] as const;
const FIRST = 112;
const BEAT = 50;
const SWIPE = 13;
/** The partner swipes a few frames after you, so the two don't move as one. */
const LAG = 7;
const swipeAt = (i: number) => FIRST + i * BEAT;
const CELEBRATE = swipeAt(ROUNDS.length - 1) + SWIPE + LAG + 2;
const PHONE_OUT = [CELEBRATE + 78, CELEBRATE + 98] as const;
const END = CELEBRATE + 96;
export const SWIPED_APART_FRAMES = END + 80;

const PHONE = { scale: 1.18, top: 640, gap: 270 } as const;

const phoneStack = (frame: number, side: 'me' | 'partner', lag: number) => {
  const i = ROUNDS.findIndex((_, k) => frame < swipeAt(k) + lag + SWIPE);
  const last = ROUNDS.length - 1;
  const index = i === -1 ? last : i;
  const round = ROUNDS[index]!;
  const kept = round[side];
  const isLast = index === last;
  const t = (frame - swipeAt(index) - lag) / SWIPE;
  const done = isLast && frame >= swipeAt(last) + lag + SWIPE;
  const x = done ? 0 : t > 0 ? getSwipeX(t, kept ? 1 : -1) : 0;
  const liked = 11 + ROUNDS.slice(0, index).filter((r) => r[side]).length + (done ? 1 : 0);
  const stack = exploreStack(done ? null : round.name, x, ROUNDS[index + 1]?.name ?? (isLast ? null : CAST.otto), liked);
  stack.base = {
    ...stack.base,
    kind: 'explore',
    matched: MATCH,
    celebration: ramp(frame, CELEBRATE, CELEBRATE + 40, (v) => v),
  } as typeof stack.base;
  return stack;
};

export const SwipedApartShort: React.FC = () => {
  const frame = useCurrentFrame();
  const hookOut = ramp(frame, HOOK_OUT, HOOK_OUT + 14);
  const phoneY =
    1980 -
    (1980 - PHONE.top) * ramp(frame, PHONE_IN[0], PHONE_IN[1], easeOutCubic) +
    (1980 - PHONE.top) * ramp(frame, PHONE_OUT[0], PHONE_OUT[1], easeInCubic);
  const labels = ramp(frame, PHONE_IN[0] + 10, PHONE_IN[1] + 6) * (1 - ramp(frame, PHONE_OUT[0], PHONE_OUT[0] + 10));
  const matchLine = ramp(frame, CELEBRATE + 16, CELEBRATE + 30, easeOutCubic) * (1 - ramp(frame, PHONE_OUT[0], PHONE_OUT[0] + 10));
  const confetti = frame >= CELEBRATE && frame < CELEBRATE + 45 ? (frame - CELEBRATE) / 45 : null;
  const showPhones = frame >= PHONE_IN[0] && frame < PHONE_OUT[1];

  return (
    <AbsoluteFill style={{ overflow: 'hidden' }}>
      <Backdrop />
      <MusicBed volume={0.3} />

      {hookOut < 1 && (
        <ShortHook
          eyebrow="Baby names"
          title="We swiped on names separately. Did we match on any?"
          opacity={1 - hookOut}
          rise={-hookOut * 120}
        />
      )}

      {/* Top line: the setup, then the match. */}
      <div
        style={{
          position: 'absolute',
          top: SHORT_SAFE.top + 60,
          left: 60,
          right: 60,
          textAlign: 'center',
          fontFamily: POPPINS,
          fontWeight: 600,
          fontSize: 64,
          lineHeight: 1.1,
          color: HEADLINE_COLOR,
          opacity: labels * (1 - matchLine),
        }}
      >
        Same names, two phones
      </div>
      <div
        style={{
          position: 'absolute',
          top: SHORT_SAFE.top + 60,
          left: 60,
          right: 60,
          textAlign: 'center',
          fontFamily: POPPINS,
          fontWeight: 600,
          fontSize: 64,
          lineHeight: 1.1,
          color: HEADLINE_COLOR,
          opacity: matchLine,
          transform: `scale(${0.9 + matchLine * 0.1})`,
        }}
      >
        We both kept {MATCH.name}
      </div>

      {(['me', 'partner'] as const).map((side, k) => (
        <div
          key={side}
          style={{
            position: 'absolute',
            top: PHONE.top - 80,
            left: REEL.width / 2 + (k === 0 ? -PHONE.gap : PHONE.gap) - 200,
            width: 400,
            textAlign: 'center',
            fontFamily: SANS,
            fontWeight: 700,
            fontSize: 36,
            color: TEXT.primary,
            opacity: labels,
          }}
        >
          {side === 'me' ? 'Me' : 'My partner'}
        </div>
      ))}

      {showPhones &&
        (['me', 'partner'] as const).map((side, k) => (
          <Phone
            key={side}
            frameWidth={REEL.width}
            scene={{
              id: k === 0 ? 'A' : 'B',
              theme: k === 0 ? 'mint' : 'blue',
              x: k === 0 ? -PHONE.gap : PHONE.gap,
              y: phoneY,
              scale: PHONE.scale,
              stack: phoneStack(frame, side, k === 0 ? 0 : LAG),
              tap: null,
              confetti,
            }}
          />
        ))}

      <ReelEndCard frame={frame} start={END} />

      {ROUNDS.map((r, i) => (
        <span key={r.name.name}>
          <Effect at={swipeAt(i)} sfx="whoosh" volume={0.3} />
          <Effect at={swipeAt(i) + LAG} sfx="whoosh" volume={0.25} />
        </span>
      ))}
      <Effect at={CELEBRATE} sfx="chime" volume={0.5} />
      <NameVoice at={CELEBRATE + 18} voice="us-female" slug="theodore" />
    </AbsoluteFill>
  );
};
