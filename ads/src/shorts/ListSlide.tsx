import type React from 'react';
import { AbsoluteFill } from 'remotion';
import { GABARITO, POPPINS, SANS } from '../fonts';
import { Backdrop } from '../layers/Backdrop';
import { CAST } from '../names';
import { CardName, Wordmark, whiteCard } from '../posts/parts';
import { ReelPhone, exploreStack } from '../reels/parts';
import { VICTORIA, type VictoriaName, wasLine } from '../posts/victoria';
import { GENDER_BADGES, HEADLINE_COLOR, TEXT } from '../theme';
import { SHORT_NAMES, type ShortName } from './data';
import { SHORT_SAFE } from './parts';
import { RISERS } from './risers';

/**
 * Slideshows (TikTok photo mode): slide 0 is the hook, then one name a slide,
 * and the last slide is the app. 1080x1920. Render each slide with
 * --props='{"deck":"<id>","slide":n}'; a deck has items.length + 2 slides.
 */
type Stat =
  | { kind: 'climb'; was: number; now: number; from?: string; to?: string; line?: string }
  | { kind: 'rank'; rank: number; label: string }
  /** Two countries' ranks side by side (UK ranks are within Bambino's names, as in the app). */
  | { kind: 'compare'; uk: number; us: number }
  /** A state's official rank, with last year's under it. */
  | { kind: 'state'; rank: number; label: string; line: string }
  | { kind: 'say' };

interface Item {
  name: string;
  gender: 'male' | 'female' | 'neutral';
  origin: string;
  phonetic: string;
  meaning: string;
  stat: Stat;
}

interface Deck {
  eyebrow: string;
  title: string;
  sub: string;
  items: readonly Item[];
  /** The card on the last slide's phone. */
  phoneName: ShortName;
}

// The app's pool calls these unisex, but US and UK births are over 90% one sex.
const MOSTLY: Record<string, Item['gender']> = { Freddie: 'male', Gabriel: 'male', Holly: 'female' };

const item = (n: ShortName, stat: Stat): Item => ({
  name: n.name,
  gender: MOSTLY[n.name] ?? n.gender,
  origin: n.origin,
  phonetic: n.phonetic,
  meaning: n.meaning,
  stat,
});

const victoriaItem = (n: VictoriaName): Item => ({
  ...n,
  stat: { kind: 'state', rank: n.rank, label: `in Victoria, ${VICTORIA.year}`, line: wasLine(n) },
});

export const DECKS = {
  Victoria: {
    eyebrow: 'Victoria, Australia',
    title: `The top baby names of ${VICTORIA.year} are out`,
    sub: `${VICTORIA.girls[0]!.name} and ${VICTORIA.boys[0]!.name} are #1`,
    items: [...VICTORIA.girls.slice(0, 3), ...VICTORIA.boys.slice(0, 3)].map(victoriaItem),
    phoneName: SHORT_NAMES.poppy,
  },
  Risers: {
    eyebrow: 'US baby names, 2025',
    title: `${RISERS.length} names that climbed the US charts fastest`,
    sub: `One went from #${RISERS[0]!.was} to #${RISERS[0]!.now}`,
    items: RISERS.map((r) => ({ ...r, stat: { kind: 'climb' as const, was: r.was, now: r.now } })),
    phoneName: SHORT_NAMES.colette,
  },
  Winter: {
    eyebrow: 'Baby names',
    title: '6 names for a baby born in winter',
    sub: 'And their US rank in 2025',
    items: [
      item(SHORT_NAMES.noelle, { kind: 'rank', rank: 202, label: 'US rank, 2025' }),
      item(SHORT_NAMES.holly, { kind: 'rank', rank: 416, label: 'US rank, 2025' }),
      item(SHORT_NAMES.ivy, { kind: 'rank', rank: 39, label: 'US rank, 2025' }),
      item(SHORT_NAMES.evangeline, { kind: 'rank', rank: 147, label: 'US rank, 2025' }),
      item(SHORT_NAMES.winter, { kind: 'rank', rank: 426, label: 'US rank, 2025' }),
      item(SHORT_NAMES.gabriel, { kind: 'rank', rank: 37, label: 'US rank, 2025' }),
    ],
    phoneName: SHORT_NAMES.noelle,
  },
  Nineteen20: {
    eyebrow: 'US baby names',
    title: '6 names from 1920 that are popular again',
    sub: 'Top 50 in 1920, top 25 today',
    items: (
      [
        [SHORT_NAMES.emma, 46],
        [SHORT_NAMES.henry, 17],
        [SHORT_NAMES.evelyn, 12],
        [SHORT_NAMES.eleanor, 25],
        [SHORT_NAMES.leo, 48],
        [SHORT_NAMES.hazel, 34],
      ] as const
    ).map(([n, then]) =>
      item(n, { kind: 'climb', was: then, now: n.rank, from: '1920', to: '2025', line: `Now #${n.rank} in the US` }),
    ),
    phoneName: SHORT_NAMES.eleanor,
  },
  British: {
    eyebrow: 'Baby names, 2025',
    title: '6 names that are big in the UK, not in the US',
    sub: 'Freddie is #10 in the UK and #1,491 in the US',
    items: (
      [
        [SHORT_NAMES.freddie, 10],
        [SHORT_NAMES.florence, 6],
        [SHORT_NAMES.archie, 11],
        [SHORT_NAMES.poppy, 7],
        [SHORT_NAMES.alfie, 16],
        [SHORT_NAMES.lottie, 30],
      ] as const
    ).map(([n, uk]) => item(n, { kind: 'compare', uk, us: n.rank })),
    phoneName: SHORT_NAMES.poppy,
  },
  FreshStart: {
    eyebrow: 'Baby names',
    title: '6 names for a fresh start',
    sub: 'Meanings of dawn, hope and new life',
    items: [SHORT_NAMES.nova, SHORT_NAMES.aurora, SHORT_NAMES.vivienne, SHORT_NAMES.zoe, SHORT_NAMES.hope, SHORT_NAMES.daisy].map((n) =>
      item(n, { kind: 'rank', rank: n.rank, label: 'US rank, 2025' }),
    ),
    phoneName: SHORT_NAMES.nova,
  },
  ThreeLetters: {
    eyebrow: 'US baby names, 2025',
    title: 'The 7 shortest names in the US top 100',
    sub: 'Three letters each. Leo is #19.',
    items: [SHORT_NAMES.kai, SHORT_NAMES.ian, SHORT_NAMES.ivy, SHORT_NAMES.zoe, SHORT_NAMES.leo, SHORT_NAMES.ava, SHORT_NAMES.mia].map((n) =>
      item(n, { kind: 'rank', rank: n.rank, label: 'US rank, 2025' }),
    ),
    phoneName: SHORT_NAMES.leo,
  },
  Jewels: {
    eyebrow: 'Baby names',
    title: '6 names that come from jewels',
    sub: 'Margot and Maisie both go back to “pearl”',
    items: [SHORT_NAMES.ruby, SHORT_NAMES.margot, SHORT_NAMES.jett, SHORT_NAMES.gemma, SHORT_NAMES.maisie, SHORT_NAMES.opal].map((n) =>
      item(n, { kind: 'rank', rank: n.rank, label: 'US rank, 2025' }),
    ),
    phoneName: SHORT_NAMES.ruby,
  },
  Sky: {
    eyebrow: 'Baby names',
    title: '5 names that come from the sky',
    sub: 'Luna is the Latin word for “moon”',
    items: [SHORT_NAMES.luna, SHORT_NAMES.stella, SHORT_NAMES.iris, SHORT_NAMES.elio, SHORT_NAMES.celeste].map((n) =>
      item(n, { kind: 'rank', rank: n.rank, label: 'US rank, 2025' }),
    ),
    phoneName: SHORT_NAMES.luna,
  },
  Trees: {
    eyebrow: 'Baby names',
    title: '6 names that come from trees',
    sub: 'From Hazel at #21 in the US to Olive at #197',
    items: [SHORT_NAMES.hazel, SHORT_NAMES.rowan, SHORT_NAMES.willow, SHORT_NAMES.magnolia, SHORT_NAMES.oakley, SHORT_NAMES.olive].map((n) =>
      item(n, { kind: 'rank', rank: n.rank, label: 'US rank, 2025' }),
    ),
    phoneName: SHORT_NAMES.willow,
  },
  Irish: {
    eyebrow: 'Say it right',
    title: '5 Irish names people often say wrong',
    sub: 'How do you say number 3?',
    items: [SHORT_NAMES.saoirse, SHORT_NAMES.niamh, SHORT_NAMES.caoimhe, SHORT_NAMES.siobhan, SHORT_NAMES.aoife].map((n) =>
      item(n.name === 'Niamh' ? { ...n, phonetic: 'NEEV' } : n, { kind: 'say' }),
    ),
    phoneName: SHORT_NAMES.maeve,
  },
} as const satisfies Record<string, Deck>;

export type DeckId = keyof typeof DECKS;
export const deckSlides = (deck: DeckId) => DECKS[deck].items.length + 2;

const Title: React.FC<{ children: React.ReactNode; size?: number }> = ({ children, size = 92 }) => (
  <div
    style={{
      fontFamily: POPPINS,
      fontWeight: 600,
      fontSize: size,
      lineHeight: 1.08,
      letterSpacing: -1.5,
      color: HEADLINE_COLOR,
      textAlign: 'center',
      textWrap: 'balance',
    }}
  >
    {children}
  </div>
);

const Small: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div
    style={{
      fontFamily: SANS,
      fontWeight: 600,
      fontSize: 32,
      letterSpacing: 3,
      textTransform: 'uppercase',
      color: TEXT.secondary,
      textAlign: 'center',
    }}
  >
    {children}
  </div>
);

const statCard: React.CSSProperties = {
  ...whiteCard,
  width: 280,
  padding: '22px 0 20px',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
};

const StatRow: React.FC<{ stat: Stat; phonetic: string }> = ({ stat, phonetic }) => {
  if (stat.kind === 'say') {
    return (
      <div
        style={{
          marginTop: 50,
          padding: '26px 60px',
          borderRadius: 999,
          backgroundColor: '#E7F6EF',
          fontFamily: POPPINS,
          fontWeight: 600,
          fontSize: 96,
          color: HEADLINE_COLOR,
        }}
      >
        {phonetic}
      </div>
    );
  }
  if (stat.kind === 'compare') {
    return (
      <div style={{ marginTop: 50, display: 'flex', gap: 34 }}>
        {[
          { rank: stat.uk, label: 'UK, 2025', color: HEADLINE_COLOR },
          { rank: stat.us, label: 'US, 2025', color: TEXT.secondary },
        ].map((c) => (
          <div key={c.label} style={{ ...statCard, width: 320 }}>
            <span style={{ fontFamily: GABARITO, fontWeight: 800, fontSize: 84, color: c.color }}>
              #{c.rank.toLocaleString('en-US')}
            </span>
            <span style={{ fontFamily: SANS, fontWeight: 600, fontSize: 28, color: TEXT.secondary }}>{c.label}</span>
          </div>
        ))}
      </div>
    );
  }
  if (stat.kind === 'rank' || stat.kind === 'state') {
    return (
      <>
        <div style={{ ...statCard, marginTop: 50, width: 360 }}>
          <span style={{ fontFamily: GABARITO, fontWeight: 800, fontSize: 84, color: HEADLINE_COLOR }}>#{stat.rank}</span>
          <span style={{ fontFamily: SANS, fontWeight: 600, fontSize: 28, color: TEXT.secondary }}>{stat.label}</span>
        </div>
        {stat.kind === 'state' && (
          <div style={{ marginTop: 30, fontFamily: SANS, fontWeight: 700, fontSize: 40, color: HEADLINE_COLOR }}>
            {stat.line}
          </div>
        )}
      </>
    );
  }
  return (
    <>
      <div style={{ marginTop: 50, display: 'flex', alignItems: 'center', gap: 34 }}>
        <div style={statCard}>
          <span style={{ fontFamily: GABARITO, fontWeight: 800, fontSize: 80, color: TEXT.secondary }}>#{stat.was}</span>
          <span style={{ fontFamily: SANS, fontWeight: 600, fontSize: 28, color: TEXT.secondary }}>{stat.from ?? '2024'}</span>
        </div>
        <span style={{ fontFamily: POPPINS, fontWeight: 600, fontSize: 70, color: HEADLINE_COLOR }}>→</span>
        <div style={statCard}>
          <span style={{ fontFamily: GABARITO, fontWeight: 800, fontSize: 80, color: HEADLINE_COLOR }}>#{stat.now}</span>
          <span style={{ fontFamily: SANS, fontWeight: 600, fontSize: 28, color: TEXT.secondary }}>{stat.to ?? '2025'}</span>
        </div>
      </div>
      <div style={{ marginTop: 30, fontFamily: SANS, fontWeight: 700, fontSize: 40, color: HEADLINE_COLOR }}>
        {stat.line ?? `Up ${stat.was - stat.now} places`}
      </div>
    </>
  );
};

export const ListSlide: React.FC<{ deck: DeckId; slide: number }> = ({ deck: id, slide }) => {
  const deck: Deck = DECKS[id];
  const last = deck.items.length + 1;
  return (
    <AbsoluteFill style={{ overflow: 'hidden' }}>
      <Backdrop />
      {slide === 0 && (
        <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', padding: '0 110px 260px' }}>
          <Small>{deck.eyebrow}</Small>
          <div style={{ marginTop: 34 }}>
            <Title size={104}>{deck.title}</Title>
          </div>
          <div style={{ marginTop: 44, fontFamily: SANS, fontSize: 40, color: TEXT.primary, textAlign: 'center' }}>
            {deck.sub}
          </div>
        </AbsoluteFill>
      )}

      {slide > 0 &&
        slide < last &&
        (() => {
          const n = deck.items[slide - 1]!;
          const badge = GENDER_BADGES[n.gender];
          const say = n.stat.kind === 'say';
          return (
            <AbsoluteFill style={{ alignItems: 'center', paddingTop: SHORT_SAFE.top + 90 }}>
              <Small>
                {slide} of {deck.items.length}
              </Small>
              <div
                style={{
                  ...whiteCard,
                  marginTop: 40,
                  width: 860,
                  padding: '70px 64px 60px',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                }}
              >
                <CardName name={n.name} gender={n.gender} size={150} />
                {!say && (
                  <div style={{ marginTop: 18, fontFamily: SANS, fontSize: 40, color: TEXT.secondary }}>{n.phonetic}</div>
                )}
                <div style={{ display: 'flex', gap: 16, marginTop: 30 }}>
                  {[
                    { label: badge.label, bg: badge.bg ?? '#F1ECF6', color: badge.text },
                    { label: n.origin, bg: '#F1ECF6', color: TEXT.secondary },
                  ].map((c) => (
                    <span
                      key={c.label}
                      style={{
                        padding: '10px 26px',
                        borderRadius: 999,
                        backgroundColor: c.bg,
                        color: c.color,
                        fontFamily: SANS,
                        fontWeight: 600,
                        fontSize: 30,
                      }}
                    >
                      {c.label}
                    </span>
                  ))}
                </div>
                <div
                  style={{
                    marginTop: 34,
                    fontFamily: SANS,
                    fontSize: 36,
                    lineHeight: 1.4,
                    color: TEXT.primary,
                    textAlign: 'center',
                    textWrap: 'balance',
                  }}
                >
                  {n.meaning}
                </div>
              </div>
              <StatRow stat={n.stat} phonetic={n.phonetic} />
            </AbsoluteFill>
          );
        })()}

      {slide === last && (
        <AbsoluteFill style={{ alignItems: 'center', paddingTop: SHORT_SAFE.top + 30 }}>
          <div style={{ padding: '0 110px' }}>
            <Title size={80}>Swipe names like these with your partner</Title>
          </div>
          <div
            style={{
              marginTop: 26,
              padding: '0 130px',
              fontFamily: SANS,
              fontSize: 38,
              lineHeight: 1.35,
              color: TEXT.primary,
              textAlign: 'center',
            }}
          >
            Any name you both like is a match.
          </div>
          <ReelPhone y={760} scale={1.5} stack={exploreStack(deck.phoneName, 0, CAST.otto, 14)} />
          <div
            style={{
              position: 'absolute',
              top: 610,
              left: 0,
              right: 0,
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'center',
              gap: 18,
            }}
          >
            <Wordmark />
            <span style={{ fontFamily: SANS, fontWeight: 600, fontSize: 32, color: TEXT.secondary }}>
              free on the App Store
            </span>
          </div>
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  );
};
