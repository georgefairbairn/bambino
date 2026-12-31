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
  /**
   * Open with the phones already up and the first swipe sooner. The first TikToks averaged about
   * a second of watch time (Dec 2026), so new videos use it. Leave the first round's caption out:
   * the hook stays up until that card has gone.
   */
  fastOpen?: boolean;
  /** The card left on screen after the last swipe. Set it when Otto would contradict the hook. */
  rest?: AdName;
}

const HOOK_HOLD = 46;
const FIRST = 72;
const FAST_FIRST = 40;
const BEAT = 44;
const SWIPE = 12;
const LAG = 8;
const PHONE = { scale: 1.2, top: 700, gap: 272 } as const;

export const twoPhoneFrames = (n: number, fastOpen = false) => (fastOpen ? FAST_FIRST : FIRST) + n * BEAT + 100 + 80;

const timing = (n: number, fastOpen: boolean) => {
  const swipeAt = (i: number) => (fastOpen ? FAST_FIRST : FIRST) + i * BEAT;
  const done = swipeAt(n - 1) + SWIPE + LAG + 2;
  return { swipeAt, done, out: [done + 66, done + 86] as const, end: done + 90 };
};

const phoneStack = (frame: number, rounds: readonly Round[], side: 'me' | 'partner', lag: number, match: boolean, fastOpen: boolean, rest: AdName) => {
  const { swipeAt, done: allDone } = timing(rounds.length, fastOpen);
  const i = rounds.findIndex((_, k) => frame < swipeAt(k) + lag + SWIPE);
  const last = rounds.length - 1;
  const index = i === -1 ? last : i;
  const round = rounds[index]!;
  const kept = round[side];
  const t = (frame - swipeAt(index) - lag) / SWIPE;
  const finished = index === last && frame >= swipeAt(last) + lag + SWIPE;
  const x = finished ? 0 : t > 0 ? getSwipeX(t, kept ? 1 : -1) : 0;
  const liked = 9 + rounds.slice(0, index).filter((r) => r[side]).length + (finished && kept ? 1 : 0);
  const next = rounds[index + 1]?.name ?? rest;
  const stack = exploreStack(finished ? (match ? null : rest) : round.name, x, finished ? null : next, liked);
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

export const TwoPhoneShort: React.FC<TwoPhoneProps> = ({ hook, rounds, closing, match, voice = 'us-female', fastOpen = false, rest = CAST.otto }) => {
  const frame = useCurrentFrame();
  const { swipeAt, done, out, end } = timing(rounds.length, fastOpen);
  const phoneY = PHONE.top + (1980 - PHONE.top) * ramp(frame, out[0], out[1], easeInCubic) - (fastOpen ? 0 : (1 - ramp(frame, 0, 14, easeOutCubic)) * 120);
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
              stack: phoneStack(frame, rounds, side, k === 0 ? 0 : LAG, match, fastOpen, rest),
              tap: null,
              confetti: match && frame >= done && frame < done + 45 ? (frame - done) / 45 : null,
            }}
          />
        ))}

      {/* A both-keep before the last card: a small match chip between the phones. */}
      {rounds.map((r, i) => {
        if (!(r.me && r.partner) || (match && i === rounds.length - 1)) return null;
        const at = swipeAt(i) + LAG + SWIPE;
        const p = ramp(frame, at, at + 8, easeOutCubic) * (1 - ramp(frame, at + 26, at + 32));
        if (p <= 0) return null;
        return (
          <div
            key={r.name.name}
            style={{
              position: 'absolute',
              top: phoneY + 560,
              left: REEL.width / 2 - 220,
              width: 440,
              padding: '18px 0',
              borderRadius: 999,
              backgroundColor: HEADLINE_COLOR,
              color: '#FFFFFF',
              textAlign: 'center',
              fontFamily: POPPINS,
              fontWeight: 600,
              fontSize: 44,
              boxShadow: '0 12px 30px rgba(5,150,105,0.35)',
              opacity: p,
              transform: `scale(${0.7 + p * 0.3})`,
            }}
          >
            Match: {r.name.name}
          </div>
        );
      })}

      <ReelEndCard frame={frame} start={end} />

      {rounds.map((r, i) => (
        <span key={r.name.name}>
          <NameVoice at={swipeAt(i) - 26} voice={voice} slug={r.name.name.toLowerCase()} volume={0.9} />
          <Effect at={swipeAt(i)} sfx="whoosh" volume={0.3} />
          <Effect at={swipeAt(i) + LAG} sfx="whoosh" volume={0.25} />
        </span>
      ))}
      {rounds.map((r, i) =>
        r.me && r.partner && !(match && i === rounds.length - 1) ? (
          <Effect key={`m${i}`} at={swipeAt(i) + LAG + SWIPE} sfx="pop" volume={0.45} />
        ) : null,
      )}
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

/** Bambino's swipe study, 2026-12-17 run: names couples agree on most (both kept). */
export const AGREE_PROPS: TwoPhoneProps = {
  hook: 'The baby names couples agree on most',
  rounds: [
    { name: SHORT_NAMES.charlie, me: true, partner: true, caption: 'Charlie' },
    { name: SHORT_NAMES.miles, me: true, partner: true, caption: 'Miles' },
    { name: SHORT_NAMES.louis, me: true, partner: true, caption: 'Louis' },
    { name: SHORT_NAMES.sawyer, me: true, partner: true, caption: 'Sawyer' },
    { name: SHORT_NAMES.theodore, me: true, partner: true, caption: 'Theodore' },
  ],
  closing: 'The names couples in Bambino agree on most. Would you both keep one?',
  match: false,
};

/** Swipe study "underrated": liked often in Bambino, ranked outside the US top 300 (SSA 2025). */
export const UNDERRATED_PROPS: TwoPhoneProps = {
  hook: 'Names Bambino couples like that are outside the US top 300',
  rounds: [
    { name: SHORT_NAMES.mae, me: true, partner: true, caption: 'Mae, US #501' },
    { name: SHORT_NAMES.indie, me: true, partner: false, caption: 'Indie, US #634' },
    { name: SHORT_NAMES.archie, me: false, partner: true, caption: 'Archie, US #301' },
    { name: SHORT_NAMES.elle, me: true, partner: true, caption: 'Elle, US #461' },
    { name: SHORT_NAMES.remy, me: true, partner: false, caption: 'Remy, US #408' },
  ],
  closing: 'US ranks are for 2025. Which would you keep?',
  match: false,
  rest: SHORT_NAMES.holly,
};

/** Swipe study "most liked" boys (Elliot, a second spelling, skipped). */
export const LIKED_BOYS_PROPS: TwoPhoneProps = {
  hook: 'The most-liked boy names in Bambino right now',
  rounds: [
    { name: SHORT_NAMES.elliott, me: true, partner: false, caption: 'Elliott' },
    { name: SHORT_NAMES.rowan, me: false, partner: true, caption: 'Rowan' },
    { name: SHORT_NAMES.noah, me: true, partner: false, caption: 'Noah' },
    { name: SHORT_NAMES.arthur, me: false, partner: false, caption: 'Arthur' },
    { name: SHORT_NAMES.miles, me: true, partner: true, caption: 'Miles' },
  ],
  closing: 'Miles it is. Which would you have kept?',
  match: true,
};

/** Swipe study "most liked" girls (Wren skipped, per George). */
export const LIKED_GIRLS_PROPS: TwoPhoneProps = {
  hook: 'The most-liked girl names in Bambino right now',
  rounds: [
    { name: SHORT_NAMES.maisie, me: true, partner: false, caption: 'Maisie' },
    { name: SHORT_NAMES.emerson, me: false, partner: true, caption: 'Emerson' },
    { name: SHORT_NAMES.ellie, me: true, partner: false, caption: 'Ellie' },
    { name: SHORT_NAMES.quinn, me: false, partner: false, caption: 'Quinn' },
    { name: SHORT_NAMES.violet, me: true, partner: true, caption: 'Violet' },
  ],
  closing: 'Violet it is. Which would you have kept?',
  match: true,
};

/** Swipe study "divisive", second set (2026-12-19 run, all in its top ten). */
export const DIVISIVE_2_PROPS: TwoPhoneProps = {
  hook: 'Norah, Freya, Bennett: names that split couples',
  rounds: [
    { name: SHORT_NAMES.norah, me: true, partner: false },
    { name: SHORT_NAMES.freya, me: false, partner: true, caption: 'Freya' },
    { name: SHORT_NAMES.bennett, me: true, partner: false, caption: 'Bennett' },
    { name: SHORT_NAMES.stevie, me: false, partner: true, caption: 'Stevie' },
    { name: SHORT_NAMES.holly, me: true, partner: false, caption: 'Holly' },
  ],
  closing: 'All in the ten names Bambino couples split on most. Which would you keep?',
  match: false,
  fastOpen: true,
};

/** Swipe study "agree", second set: the other five of its published top ten (2026-12-19 run). */
export const AGREE_2_PROPS: TwoPhoneProps = {
  hook: 'Oliver, Eleanor, Quinn: names couples agree on',
  rounds: [
    { name: SHORT_NAMES.oliver, me: true, partner: true },
    { name: SHORT_NAMES.eleanor, me: true, partner: true, caption: 'Eleanor' },
    { name: SHORT_NAMES.quinn, me: true, partner: true, caption: 'Quinn' },
    { name: SHORT_NAMES.arlo, me: true, partner: true, caption: 'Arlo' },
    { name: SHORT_NAMES.skylar, me: true, partner: true, caption: 'Skylar' },
  ],
  closing: 'Five of the names Bambino couples agree on most. Would you both keep one?',
  match: false,
  fastOpen: true,
};

/** Swipe study "underrated", second set (2026-12-19 run): liked often in Bambino, outside the US top 300 (SSA 2025). */
export const UNDERRATED_2_PROPS: TwoPhoneProps = {
  hook: 'Billie, Macie, Harley, Blaire: outside the US top 300',
  rounds: [
    { name: SHORT_NAMES.billie, me: true, partner: false },
    { name: SHORT_NAMES.macie, me: false, partner: true, caption: 'Macie, US #438' },
    { name: SHORT_NAMES.harley, me: true, partner: false, caption: 'Harley, US #418' },
    { name: SHORT_NAMES.blaire, me: true, partner: true, caption: 'Blaire, US #384' },
  ],
  closing: 'Couples in Bambino often like these. Which would you keep?',
  match: false,
  fastOpen: true,
  rest: SHORT_NAMES.holly,
};

/** Swipe study "most liked" girls, second set: five more of its top ten (2026-12-19 run). */
export const LIKED_GIRLS_2_PROPS: TwoPhoneProps = {
  hook: 'Maeve, Nora, Charlie: girl names people like most',
  rounds: [
    { name: SHORT_NAMES.maeve, me: true, partner: false },
    { name: SHORT_NAMES.nora, me: false, partner: true, caption: 'Nora' },
    { name: SHORT_NAMES.charlie, me: true, partner: false, caption: 'Charlie' },
    { name: SHORT_NAMES.noa, me: false, partner: true, caption: 'Noa' },
    { name: SHORT_NAMES.sadie, me: true, partner: true, caption: 'Sadie' },
  ],
  closing: 'All five are in the ten most-liked girl names in Bambino. Which would you keep?',
  match: true,
  fastOpen: true,
};

/** Swipe study "most liked" boys, second set: five of its top ten (2026-12-19 run). */
export const LIKED_BOYS_2_PROPS: TwoPhoneProps = {
  hook: 'Oliver, Archie, Theodore: boy names people like most',
  rounds: [
    { name: SHORT_NAMES.oliver, me: false, partner: true },
    { name: SHORT_NAMES.archie, me: true, partner: false, caption: 'Archie' },
    { name: SHORT_NAMES.theodore, me: false, partner: true, caption: 'Theodore' },
    { name: SHORT_NAMES.rowan, me: true, partner: false, caption: 'Rowan' },
    { name: SHORT_NAMES.arthur, me: true, partner: true, caption: 'Arthur' },
  ],
  closing: 'All five are in the ten most-liked boy names in Bambino. Which would you keep?',
  match: true,
  fastOpen: true,
};

/** Every short with its composition id suffix. */
export const TWO_PHONE_SHORTS = {
  POV: POV_PROPS,
  Divisive: DIVISIVE_PROPS,
  Divisive2: DIVISIVE_2_PROPS,
  Agree: AGREE_PROPS,
  Agree2: AGREE_2_PROPS,
  Underrated: UNDERRATED_PROPS,
  Underrated2: UNDERRATED_2_PROPS,
  LikedBoys: LIKED_BOYS_PROPS,
  LikedBoys2: LIKED_BOYS_2_PROPS,
  LikedGirls: LIKED_GIRLS_PROPS,
  LikedGirls2: LIKED_GIRLS_2_PROPS,
} as const;
