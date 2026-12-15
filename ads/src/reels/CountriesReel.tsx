import type React from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { GABARITO, POPPINS, SANS } from '../fonts';
import { sheetScrollFor } from '../geometry';
import { Backdrop } from '../layers/Backdrop';
import { type MatchedName } from '../names';
import { CAST } from '../names';
import { type ScreenStack, easeInCubic, easeOutCubic } from '../scene';
import { TEXT } from '../theme';
import { CardName, whiteCard } from '../posts/parts';
import { FLORENCE, LATEST_YEAR } from './data';
import {
  CARD_STATS_TAP,
  ReelEndCard,
  ReelPhone,
  ReelTitle,
  SAFE,
  countryTabCentre,
  easeOutBack,
  exploreStack,
  ramp,
  tapAt,
} from './parts';

/**
 * Option A, "One name, three countries": a name's 2025 rank in the US, UK and
 * Australia, then the 1.4.0 popularity sheet stepping through the US / UK / AU
 * tabs. Frame 0 is the hook, fully legible, since it is the autoplay thumbnail.
 */
export const COUNTRIES_FRAMES = 500;

const T = {
  hookOut: [62, 80],
  rows: [78, 103, 128],
  rowsOut: [196, 214],
  title: [208, 226],
  phoneIn: [214, 242],
  cardTap: 256,
  sheet: [262, 278],
  usChart: [280, 306],
  ukTap: 318,
  ukSlide: [322, 330],
  ukChart: [330, 356],
  auTap: 368,
  auSlide: [372, 380],
  auChart: [380, 406],
  out: [418, 436],
  end: 432,
} as const;

const PHONE = { scale: 1.65, top: 400 } as const;
const COUNTRIES = [
  { flag: '\u{1F1FA}\u{1F1F8}', label: 'United States', key: 'us' },
  { flag: '\u{1F1EC}\u{1F1E7}', label: 'United Kingdom', key: 'uk' },
  { flag: '\u{1F1E6}\u{1F1FA}', label: 'Australia', key: 'au' },
] as const;

const rankIn = (name: MatchedName, key: 'us' | 'uk' | 'au') =>
  key === 'us' ? name.rank : key === 'uk' ? name.uk.rank : name.au!.rank;

export const CountriesReel: React.FC<{ name?: MatchedName }> = ({ name = FLORENCE }) => {
  const frame = useCurrentFrame();
  const hookOut = ramp(frame, T.hookOut[0], T.hookOut[1]);
  const rowsOut = ramp(frame, T.rowsOut[0], T.rowsOut[1]);

  // The phone opens on the name's card, taps its rank row, and the sheet rises.
  const visiblePoints = (1920 - PHONE.top) / PHONE.scale;
  const scroll = sheetScrollFor(visiblePoints);
  const slide = ramp(frame, T.ukSlide[0], T.ukSlide[1]) + ramp(frame, T.auSlide[0], T.auSlide[1]);
  const country = frame >= T.auSlide[0] + 4 ? 'au' : frame >= T.ukSlide[0] + 4 ? 'gb' : 'us';
  const chart =
    country === 'au'
      ? ramp(frame, T.auChart[0], T.auChart[1], easeOutCubic)
      : country === 'gb'
        ? ramp(frame, T.ukChart[0], T.ukChart[1], easeOutCubic)
        : ramp(frame, T.usChart[0], T.usChart[1], easeOutCubic);
  const stack: ScreenStack = {
    ...exploreStack(name, 0, CAST.otto, 4),
    sheet: frame >= T.sheet[0] ? { kind: 'detail', chart, country, tabSlide: slide, scroll } : null,
    sheetProgress: ramp(frame, T.sheet[0], T.sheet[1], easeOutCubic),
  };
  const uk = countryTabCentre(1, scroll);
  const au = countryTabCentre(2, scroll);
  const tap =
    tapAt(frame, T.cardTap, CARD_STATS_TAP.x, CARD_STATS_TAP.y) ??
    tapAt(frame, T.ukTap, uk.x, uk.y) ??
    tapAt(frame, T.auTap, au.x, au.y);
  const phoneY =
    1980 -
    (1980 - PHONE.top) * ramp(frame, T.phoneIn[0], T.phoneIn[1], easeOutCubic) +
    (1980 - PHONE.top) * ramp(frame, T.out[0], T.out[1], easeInCubic);
  const titleIn = ramp(frame, T.title[0], T.title[1], easeOutCubic) * (1 - ramp(frame, T.out[0], T.out[1]));

  return (
    <AbsoluteFill style={{ overflow: 'hidden' }}>
      <Backdrop />

      {/* Hook: legible on frame 0. */}
      {hookOut < 1 && (
        <AbsoluteFill
          style={{
            alignItems: 'center',
            justifyContent: 'center',
            opacity: 1 - hookOut,
            transform: `translateY(${-hookOut * 140}px)`,
          }}
        >
          <div style={{ textAlign: 'center', fontFamily: POPPINS, fontWeight: 600, fontSize: 84, lineHeight: 1.15, color: '#059669' }}>
            How popular is
          </div>
          <div style={{ marginTop: 28 }}>
            <CardName name={`${name.name}?`} gender={name.gender === 'male' ? 'male' : 'female'} size={170} />
          </div>
        </AbsoluteFill>
      )}

      {/* Three countries, one rank each. */}
      {frame >= T.rows[0] && rowsOut < 1 && (
        <AbsoluteFill
          style={{
            alignItems: 'center',
            paddingTop: SAFE.top + 40,
            opacity: 1 - rowsOut,
            transform: `translateY(${-rowsOut * 80}px)`,
          }}
        >
          <div style={{ opacity: ramp(frame, T.rows[0], T.rows[0] + 14) }}>
            <CardName name={name.name} gender={name.gender === 'male' ? 'male' : 'female'} size={120} />
          </div>
          <div
            style={{
              marginTop: 18,
              fontFamily: SANS,
              fontWeight: 600,
              fontSize: 32,
              letterSpacing: 2,
              textTransform: 'uppercase',
              color: TEXT.secondary,
              opacity: ramp(frame, T.rows[0], T.rows[0] + 14),
            }}
          >
            Rank in {LATEST_YEAR}
          </div>
          <div style={{ marginTop: 48, display: 'flex', flexDirection: 'column', gap: 28, width: 880 }}>
            {COUNTRIES.map((c, i) => {
              const p = ramp(frame, T.rows[i]!, T.rows[i]! + 16, (t) => t);
              return (
                <div
                  key={c.key}
                  style={{
                    ...whiteCard,
                    display: 'flex',
                    alignItems: 'center',
                    padding: '34px 48px',
                    gap: 30,
                    opacity: Math.min(1, p * 2),
                    transform: `translateY(${(1 - easeOutBack(p)) * 60}px)`,
                  }}
                >
                  <span style={{ fontSize: 64 }}>{c.flag}</span>
                  <span style={{ flex: 1, fontFamily: SANS, fontWeight: 600, fontSize: 40, color: TEXT.primary }}>
                    {c.label}
                  </span>
                  <span style={{ fontFamily: GABARITO, fontWeight: 800, fontSize: 88, color: TEXT.primary }}>
                    #{rankIn(name, c.key)}
                  </span>
                </div>
              );
            })}
          </div>
        </AbsoluteFill>
      )}

      {/* The app shows the same, for any name. */}
      {titleIn > 0 && (
        <ReelTitle top={SAFE.top - 20} size={64} opacity={titleIn} rise={(1 - titleIn) * 24}>
          Every name, ranked in the US, UK and Australia
        </ReelTitle>
      )}
      {frame >= T.phoneIn[0] && frame < T.out[1] && (
        <ReelPhone y={phoneY} scale={PHONE.scale} stack={stack} tap={tap} sheetName={name} />
      )}

      <ReelEndCard frame={frame} start={T.end} />
    </AbsoluteFill>
  );
};
