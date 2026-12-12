import type React from 'react';
import { AbsoluteFill } from 'remotion';
import { POPPINS, SANS } from '../fonts';
import { Backdrop } from '../layers/Backdrop';
import { GENDER_BADGES, HEADLINE_COLOR, TEXT } from '../theme';
import { SPOTLIGHTS, type SpotlightId } from './data';
import { CardName, column, stage, Eyebrow, whiteCard, Wordmark } from './parts';

const fmt = (n: number) => `#${n.toLocaleString('en-US')}`;

/**
 * One name, set like the app's detail sheet: the name over its underline,
 * pronunciation, origin, meaning, and its climb through the US ranks.
 */
export const SpotlightPost: React.FC<{ id: SpotlightId }> = ({ id }) => {
  const s = SPOTLIGHTS[id];
  const badge = GENDER_BADGES[s.gender];
  return (
    <AbsoluteFill>
      <Backdrop />
      <AbsoluteFill style={column}>
        <div style={stage}>
        <Eyebrow>Name spotlight</Eyebrow>
        <div
          style={{
            ...whiteCard,
            marginTop: 40,
            width: '100%',
            padding: '64px 56px 56px',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
          }}
        >
          <CardName name={s.name} gender={s.gender} size={150} />
          <div style={{ marginTop: 22, fontFamily: SANS, fontSize: 34, color: TEXT.secondary }}>
            {s.phonetic}
          </div>
          <div style={{ marginTop: 24, display: 'flex', gap: 16 }}>
            {[
              { label: badge.label, bg: badge.bg, color: badge.text },
              { label: s.origin, bg: '#F1ECF6', color: TEXT.secondary },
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
                  fontSize: 28,
                }}
              >
                {chip.label}
              </span>
            ))}
          </div>
          <div
            style={{
              marginTop: 36,
              fontFamily: SANS,
              fontSize: 34,
              lineHeight: 1.4,
              color: TEXT.primary,
              textAlign: 'center',
              textWrap: 'balance',
            }}
          >
            {s.meaning}
          </div>
        </div>
        <div style={{ marginTop: 48, display: 'flex', alignItems: 'center', gap: 20 }}>
          {s.ranks.map((r, i) => (
            <div key={r.year} style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
              {i > 0 && (
                <span style={{ fontFamily: POPPINS, fontSize: 40, color: TEXT.muted }}>→</span>
              )}
              <div style={{ textAlign: 'center' }}>
                <div
                  style={{
                    fontFamily: POPPINS,
                    fontWeight: 600,
                    fontSize: i === s.ranks.length - 1 ? 60 : 44,
                    color: i === s.ranks.length - 1 ? HEADLINE_COLOR : TEXT.secondary,
                  }}
                >
                  {fmt(r.rank)}
                </div>
                <div style={{ fontFamily: SANS, fontWeight: 500, fontSize: 26, color: TEXT.muted }}>
                  in {r.year}
                </div>
              </div>
            </div>
          ))}
        </div>
        </div>
        <Wordmark />
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
