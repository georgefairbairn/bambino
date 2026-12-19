import type React from 'react';
import { AbsoluteFill } from 'remotion';
import { GABARITO, POPPINS, SANS } from '../fonts';
import { Backdrop } from '../layers/Backdrop';
import { CAST } from '../names';
import { CardName, Wordmark, whiteCard } from '../posts/parts';
import { ReelPhone, exploreStack } from '../reels/parts';
import { GENDER_BADGES, HEADLINE_COLOR, TEXT } from '../theme';
import { SHORT_SAFE } from './parts';
import { RISERS } from './risers';
import { SHORT_NAMES } from './data';

/**
 * Slideshow (TikTok photo mode, Instagram carousel): the names that climbed
 * fastest in the US in 2025. Slide 0 is the hook, 1..n one name each, and the
 * last slide is the app. 1080x1920.
 */
export const RISERS_SLIDES = RISERS.length + 2;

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

const Small: React.FC<{ children: React.ReactNode; style?: React.CSSProperties }> = ({ children, style }) => (
  <div
    style={{
      fontFamily: SANS,
      fontWeight: 600,
      fontSize: 32,
      letterSpacing: 3,
      textTransform: 'uppercase',
      color: TEXT.secondary,
      textAlign: 'center',
      ...style,
    }}
  >
    {children}
  </div>
);

export const RisersSlide: React.FC<{ slide: number }> = ({ slide }) => {
  const last = RISERS_SLIDES - 1;
  return (
    <AbsoluteFill style={{ overflow: 'hidden' }}>
      <Backdrop />
      {slide === 0 && (
        <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', padding: '0 110px 260px' }}>
          <Small>US baby names, 2025</Small>
          <div style={{ marginTop: 34 }}>
            <Title size={104}>{RISERS.length} names that shot up the charts this year</Title>
          </div>
          <div style={{ marginTop: 44, fontFamily: SANS, fontSize: 40, color: TEXT.primary, textAlign: 'center' }}>
            One went from #{RISERS[0]!.was} to #{RISERS[0]!.now}
          </div>
        </AbsoluteFill>
      )}

      {slide > 0 && slide < last && (() => {
        const n = RISERS[slide - 1]!;
        const badge = GENDER_BADGES[n.gender];
        return (
          <AbsoluteFill style={{ alignItems: 'center', paddingTop: SHORT_SAFE.top + 90 }}>
            <Small>
              {slide} of {RISERS.length}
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
              <div style={{ marginTop: 18, fontFamily: SANS, fontSize: 40, color: TEXT.secondary }}>{n.phonetic}</div>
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
            <div style={{ marginTop: 50, display: 'flex', alignItems: 'center', gap: 34 }}>
              {[
                { label: '2024', value: n.was, color: TEXT.secondary },
                { label: '2025', value: n.now, color: HEADLINE_COLOR },
              ].map((s, i) => (
                <div key={s.label} style={{ display: 'flex', alignItems: 'center', gap: 34 }}>
                  {i === 1 && (
                    <span style={{ fontFamily: POPPINS, fontWeight: 600, fontSize: 70, color: HEADLINE_COLOR }}>→</span>
                  )}
                  <div
                    style={{
                      ...whiteCard,
                      width: 280,
                      padding: '22px 0 20px',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                    }}
                  >
                    <span style={{ fontFamily: GABARITO, fontWeight: 800, fontSize: 80, color: s.color }}>#{s.value}</span>
                    <span style={{ fontFamily: SANS, fontWeight: 600, fontSize: 28, color: TEXT.secondary }}>{s.label}</span>
                  </div>
                </div>
              ))}
            </div>
            <div style={{ marginTop: 30, fontFamily: SANS, fontWeight: 700, fontSize: 40, color: HEADLINE_COLOR }}>
              Up {n.was - n.now} places
            </div>
          </AbsoluteFill>
        );
      })()}

      {slide === last && (
        <AbsoluteFill style={{ alignItems: 'center', paddingTop: SHORT_SAFE.top + 30 }}>
          <div style={{ padding: '0 110px' }}>
            <Title size={80}>Swipe names like these with your partner</Title>
          </div>
          <div style={{ marginTop: 26, padding: '0 130px', fontFamily: SANS, fontSize: 38, lineHeight: 1.35, color: TEXT.primary, textAlign: 'center' }}>
            Any name you both like is a match.
          </div>
          <ReelPhone
            y={760}
            scale={1.5}
            stack={exploreStack(SHORT_NAMES.colette, 0, CAST.otto, 14)}
          />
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
            <span style={{ fontFamily: SANS, fontWeight: 600, fontSize: 32, color: TEXT.secondary }}>free on the App Store</span>
          </div>
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  );
};
