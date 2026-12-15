import type React from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { getSwipeX } from '../card-visuals';
import { GABARITO, SANS } from '../fonts';
import { Backdrop } from '../layers/Backdrop';
import { CAST, type MatchedName } from '../names';
import { easeInCubic, easeOutCubic } from '../scene';
import { GENDER_BADGES, TEXT } from '../theme';
import { CardName, Eyebrow, whiteCard } from '../posts/parts';
import { LATEST_YEAR, OSCAR, PHONETIC } from './data';
import { ReelEndCard, ReelPhone, SAFE, easeOutBack, exploreStack, ramp } from './parts';

/**
 * Option B, "Name of the week": the name as a title card, its swipe card in
 * the app getting a like, then what it means and where it ranks in the US, UK
 * and Australia. Frame 0 is the title card.
 */
export const NAME_OF_WEEK_FRAMES = 470;

const T = {
  hookUp: [56, 82],
  phoneIn: [70, 98],
  swipe: [138, 152],
  phoneOut: [166, 188],
  sheet: [182, 206],
  ranks: [236, 252, 268],
  out: [380, 398],
  end: 396,
} as const;

const PHONE = { scale: 1.45, top: 560 } as const;
const FLAGS = [
  { flag: '\u{1F1FA}\u{1F1F8}', label: 'US' },
  { flag: '\u{1F1EC}\u{1F1E7}', label: 'UK' },
  { flag: '\u{1F1E6}\u{1F1FA}', label: 'Australia' },
] as const;

/** The first sentence of the app's meaning, so the card stays short enough to read in a Reel. */
const firstSentence = (text: string) => text.match(/^.*?[.!?]['’\"]?(?=\s|$)/)?.[0] ?? text;

export const NameOfWeekReel: React.FC<{ name?: MatchedName; phonetic?: string }> = ({
  name = OSCAR,
  phonetic = PHONETIC.Oscar,
}) => {
  const frame = useCurrentFrame();
  const gender = name.gender === 'male' ? 'male' : 'female';
  const badge = GENDER_BADGES[name.gender];
  const up = ramp(frame, T.hookUp[0], T.hookUp[1]);
  const out = ramp(frame, T.out[0], T.out[1]);

  const phoneY =
    1980 -
    (1980 - PHONE.top) * ramp(frame, T.phoneIn[0], T.phoneIn[1], easeOutCubic) +
    (1980 - PHONE.top) * ramp(frame, T.phoneOut[0], T.phoneOut[1], easeInCubic);
  const swipeT = (frame - T.swipe[0]) / (T.swipe[1] - T.swipe[0]);
  const x = frame < T.swipe[0] ? 0 : getSwipeX(swipeT, 1);
  const liked = frame >= T.swipe[1] ? 5 : 4;
  const sheet = ramp(frame, T.sheet[0], T.sheet[1], easeOutCubic);
  const ranks = [name.rank, name.uk.rank, name.au?.rank] as const;

  return (
    <AbsoluteFill style={{ overflow: 'hidden' }}>
      <Backdrop />

      {/* Title card, which then rises to head the frame. */}
      <AbsoluteFill
        style={{
          alignItems: 'center',
          justifyContent: 'center',
          opacity: 1 - out,
          transform: `translateY(${-up * 600}px) scale(${1 - up * 0.32})`,
        }}
      >
        <Eyebrow>Name of the week</Eyebrow>
        <div style={{ marginTop: 36 }}>
          <CardName name={name.name} gender={gender} size={200} />
        </div>
        <div style={{ marginTop: 26, fontFamily: SANS, fontSize: 44, color: TEXT.secondary }}>{phonetic}</div>
      </AbsoluteFill>

      {frame >= T.phoneIn[0] && frame < T.phoneOut[1] && (
        <ReelPhone
          y={phoneY}
          scale={PHONE.scale}
          stack={exploreStack(frame < T.swipe[1] ? name : CAST.otto, frame < T.swipe[1] ? x : 0, frame < T.swipe[1] ? CAST.otto : null, liked)}
        />
      )}

      {/* What it means, and its rank in each country. */}
      {sheet > 0 && (
        <AbsoluteFill
          style={{
            alignItems: 'center',
            paddingTop: SAFE.top + 330,
            opacity: Math.min(1, sheet * 1.5) * (1 - out),
            transform: `translateY(${(1 - sheet) * 120}px)`,
          }}
        >
          <div
            style={{
              ...whiteCard,
              width: 900,
              padding: '44px 56px 48px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
            }}
          >
            <div style={{ display: 'flex', gap: 16 }}>
              {[
                { label: badge.label, bg: badge.bg ?? '#F1ECF6', color: badge.text },
                { label: name.origin, bg: '#F1ECF6', color: TEXT.secondary },
              ].map((chip) => (
                <span
                  key={chip.label}
                  style={{
                    padding: '10px 26px',
                    borderRadius: 999,
                    backgroundColor: chip.bg,
                    color: chip.color,
                    fontFamily: SANS,
                    fontWeight: 600,
                    fontSize: 30,
                  }}
                >
                  {chip.label}
                </span>
              ))}
            </div>
            <div
              style={{
                marginTop: 30,
                fontFamily: SANS,
                fontSize: 38,
                lineHeight: 1.4,
                color: TEXT.primary,
                textAlign: 'center',
                textWrap: 'balance',
              }}
            >
              {firstSentence(name.meaning)}
            </div>
          </div>
          <div
            style={{
              marginTop: 40,
              fontFamily: SANS,
              fontWeight: 600,
              fontSize: 28,
              letterSpacing: 2,
              textTransform: 'uppercase',
              color: TEXT.secondary,
              opacity: ramp(frame, T.ranks[0], T.ranks[0] + 10),
            }}
          >
            Rank in {LATEST_YEAR}
          </div>
          <div style={{ marginTop: 20, display: 'flex', gap: 24 }}>
            {FLAGS.map((f, i) => {
              const p = ramp(frame, T.ranks[i]!, T.ranks[i]! + 14, (t) => t);
              return (
                <div
                  key={f.label}
                  style={{
                    ...whiteCard,
                    width: 280,
                    padding: '26px 0 24px',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    opacity: Math.min(1, p * 2),
                    transform: `translateY(${(1 - easeOutBack(p)) * 50}px)`,
                  }}
                >
                  <span style={{ fontSize: 52 }}>{f.flag}</span>
                  <span style={{ marginTop: 6, fontFamily: GABARITO, fontWeight: 800, fontSize: 76, color: TEXT.primary }}>
                    #{ranks[i]}
                  </span>
                  <span style={{ fontFamily: SANS, fontWeight: 600, fontSize: 28, color: TEXT.secondary }}>{f.label}</span>
                </div>
              );
            })}
          </div>
        </AbsoluteFill>
      )}

      <ReelEndCard frame={frame} start={T.end} />
    </AbsoluteFill>
  );
};
