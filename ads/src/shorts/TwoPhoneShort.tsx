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
import { Effect, MusicBed, NameVoice, SHORT_SAFE } from './parts';

/**
 * Two phones side by side ("Me" and "My partner"), the same names on each,
 * swiped by each partner. The hook sits over the phones from frame 0, so the
 * first second already moves. Each round can carry its own caption.
 */
export interface Round {
  name: AdName;
  me: boolean;
  partner: boolean;
  /** Caption over the phones while this card is up. */
  caption?: string;
}

export interface TwoPhoneProps {
  hook: string;
  rounds: readonly Round[];
  /** Line once the last card is swiped (a match, or the question for the comments). */
  closing: string;
  /** Celebrate the last round as a match. */
  match: boolean;
  voice?: 'us-female' | 'us-male';
}

const HOOK_HOLD = 46;
const FIRST = 40;
const BEAT = 44;
const SWIPE = 12;
const LAG = 8;
const PHONE = { scale: 1.2, top: 700, gap: 272 } as const;

export const twoPhoneFrames = (n: number) => FIRST + n * BEAT + 100 + 80;

const timing = (n: number) => {
  const swipeAt = (i: number) => FIRST + i * BEAT;
  const done = swipeAt(n - 1) + SWIPE + LAG + 2;
  return { swipeAt, done, out: [done + 66, done + 86] as const, end: done + 90 };
};

const phoneStack = (frame: number, rounds: readonly Round[], side: 'me' | 'partner', lag: number, match: boolean) => {
  const { swipeAt, done: allDone } = timing(rounds.length);
  const i = rounds.findIndex((_, k) => frame < swipeAt(k) + lag + SWIPE);
  const last = rounds.length - 1;
  const index = i === -1 ? last : i;
  const round = rounds[index]!;
  const kept = round[side];
  const t = (frame - swipeAt(index) - lag) / SWIPE;
  const finished = index === last && frame >= swipeAt(last) + lag + SWIPE;
  const x = finished ? 0 : t > 0 ? getSwipeX(t, kept ? 1 : -1) : 0;
  const liked = 9 + rounds.slice(0, index).filter((r) => r[side]).length + (finished && kept ? 1 : 0);
  const next = rounds[index + 1]?.name ?? CAST.otto;
  const stack = exploreStack(finished ? (match ? null : CAST.otto) : round.name, x, finished ? null : next, liked);
  stack.base = {
    ...stack.base,
    kind: 'explore',
    matched: rounds[last]!.name,
    celebration: match ? ramp(frame, allDone, allDone + 40, (v) => v) : 0,
  } as typeof stack.base;
  return stack;
};

const Line: React.FC<{ text: string; opacity: number; size?: number; scale?: number }> = ({
  text,
  opacity,
  size = 68,
  scale = 1,
}) => (
  <div
    style={{
      position: 'absolute',
      top: SHORT_SAFE.top + 20,
      left: 70,
      right: 70,
      height: 330,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      textAlign: 'center',
      fontFamily: POPPINS,
      fontWeight: 600,
      fontSize: size,
      lineHeight: 1.1,
      letterSpacing: -1,
      color: HEADLINE_COLOR,
      textWrap: 'balance',
      opacity,
      transform: `scale(${scale})`,
    }}
  >
    {text}
  </div>
);

export const TwoPhoneShort: React.FC<TwoPhoneProps> = ({ hook, rounds, closing, match, voice = 'us-female' }) => {
  const frame = useCurrentFrame();
  const { swipeAt, done, out, end } = timing(rounds.length);
  const phoneY = PHONE.top + (1980 - PHONE.top) * ramp(frame, out[0], out[1], easeInCubic) - (1 - ramp(frame, 0, 14, easeOutCubic)) * 120;
  const fadeOut = 1 - ramp(frame, out[0], out[0] + 10);

  // Which caption is up: hook, then each round's caption, then the closing line.
  const index = rounds.findIndex((_, k) => frame < swipeAt(k) + SWIPE + LAG);
  const hookOp = 1 - ramp(frame, HOOK_HOLD, HOOK_HOLD + 8);
  const closingOp = ramp(frame, done + 10, done + 22, easeOutCubic) * fadeOut;
  const caption = index >= 0 ? rounds[index]!.caption : undefined;
  const sinceCaption = index > 0 ? frame - (swipeAt(index - 1) + SWIPE + LAG) : frame - HOOK_HOLD - 8;
  const captionOp = frame < HOOK_HOLD + 8 ? 0 : Math.min(1, sinceCaption / 6) * (1 - closingOp);

  return (
    <AbsoluteFill style={{ overflow: 'hidden' }}>
      <Backdrop />
      <MusicBed volume={0.3} />

      <Line text={hook} opacity={hookOp} size={74} />
      {caption && <Line text={caption} opacity={captionOp} />}
      <Line text={closing} opacity={closingOp} scale={0.92 + closingOp * 0.08} />

      {(['me', 'partner'] as const).map((side, k) => (
        <div
          key={side}
          style={{
            position: 'absolute',
            top: phoneY - 66,
            left: REEL.width / 2 + (k === 0 ? -PHONE.gap : PHONE.gap) - 200,
            width: 400,
            textAlign: 'center',
            fontFamily: SANS,
            fontWeight: 700,
            fontSize: 38,
            color: TEXT.primary,
            opacity: fadeOut,
          }}
        >
          {side === 'me' ? 'Me' : 'My partner'}
        </div>
      ))}

      {frame < out[1] &&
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
              stack: phoneStack(frame, rounds, side, k === 0 ? 0 : LAG, match),
              tap: null,
              confetti: match && frame >= done && frame < done + 45 ? (frame - done) / 45 : null,
            }}
          />
        ))}

      <ReelEndCard frame={frame} start={end} />

      {rounds.map((r, i) => (
        <span key={r.name.name}>
          <NameVoice at={swipeAt(i) - 26} voice={voice} slug={r.name.name.toLowerCase()} volume={0.9} />
          <Effect at={swipeAt(i)} sfx="whoosh" volume={0.3} />
          <Effect at={swipeAt(i) + LAG} sfx="whoosh" volume={0.25} />
        </span>
      ))}
      {match && <Effect at={done} sfx="chime" volume={0.5} />}
      {!match && <Effect at={done + 10} sfx="pop" volume={0.4} />}
    </AbsoluteFill>
  );
};

/** "POV: you swipe separately", a quick story that ends on a match. */
export const POV_PROPS: TwoPhoneProps = {
  hook: 'POV: you and your partner swipe baby names separately',
  rounds: [
    { name: SHORT_NAMES.margot, me: true, partner: false, caption: 'Margot? Not for them' },
    { name: SHORT_NAMES.arlo, me: false, partner: true, caption: 'Arlo? Not for you' },
    { name: SHORT_NAMES.eloise, me: true, partner: false, caption: 'Eloise? Still no' },
    { name: SHORT_NAMES.juniper, me: false, partner: false, caption: 'Juniper? Both pass' },
    { name: SHORT_NAMES.theodore, me: true, partner: true, caption: 'Then Theodore comes up' },
  ],
  closing: 'You both kept Theodore. It’s a match.',
  match: true,
};

/** The names that split couples most in Bambino's swipe study (2026-12-17 run). */
export const DIVISIVE_PROPS: TwoPhoneProps = {
  hook: 'The baby names couples disagree on most',
  rounds: [
    { name: SHORT_NAMES.sage, me: true, partner: false, caption: 'Sage' },
    { name: SHORT_NAMES.madison, me: false, partner: true, caption: 'Madison' },
    { name: SHORT_NAMES.harper, me: true, partner: false, caption: 'Harper' },
    { name: SHORT_NAMES.frankie, me: false, partner: true, caption: 'Frankie' },
    { name: SHORT_NAMES.nora, me: true, partner: false, caption: 'Nora' },
  ],
  closing: 'From 277,000 swipes in Bambino. Which side are you on?',
  match: false,
};

export const PovShort: React.FC = () => <TwoPhoneShort {...POV_PROPS} />;
export const DivisiveShort: React.FC = () => <TwoPhoneShort {...DIVISIVE_PROPS} />;
