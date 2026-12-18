import type React from 'react';
import { AbsoluteFill } from 'remotion';
import { POPPINS, SANS } from '../fonts';
import { Backdrop } from '../layers/Backdrop';
import { HEADLINE_COLOR, TEXT } from '../theme';
import { VERSUS, type VersusId, type VersusSide } from './data';
import { CardName, column, stage, Eyebrow, PostTitle, whiteCard, Wordmark } from './parts';

const Side: React.FC<{ side: VersusSide; tilt: number }> = ({ side, tilt }) => (
  <div
    style={{
      ...whiteCard,
      width: 420,
      height: 560,
      padding: '0 28px',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      transform: `rotate(${tilt}deg)`,
    }}
  >
    {/* Long names shrink so they stay inside the card (Theodore overflowed at 110). */}
    <CardName
      name={side.name}
      gender={side.gender}
      size={side.name.length > 6 ? Math.round((110 * 6.5) / side.name.length) : 110}
    />
    <div
      style={{
        marginTop: 28,
        fontFamily: SANS,
        fontWeight: 500,
        fontSize: 30,
        color: TEXT.secondary,
        textAlign: 'center',
      }}
    >
      {side.meaning}
    </div>
    <div style={{ marginTop: 36, fontFamily: POPPINS, fontWeight: 600, fontSize: 40, color: HEADLINE_COLOR }}>
      #{side.rank}
    </div>
    <div style={{ fontFamily: SANS, fontWeight: 500, fontSize: 24, color: TEXT.muted }}>
      US rank, {side.year ?? 2023}
    </div>
  </div>
);

/** Two swipe cards side by side and a question, for comments and polls. */
export const VersusPost: React.FC<{ id: VersusId }> = ({ id }) => {
  const v = VERSUS[id];
  return (
    <AbsoluteFill>
      <Backdrop />
      <AbsoluteFill style={column}>
        <div style={stage}>
        <Eyebrow>This or that</Eyebrow>
        <div style={{ marginTop: 18 }}>
          <PostTitle size={70}>{v.title}</PostTitle>
        </div>
        <div style={{ marginTop: 80, display: 'flex', alignItems: 'center', gap: 36 }}>
          <Side side={v.a} tilt={-3} />
          <Side side={v.b} tilt={3} />
        </div>
        </div>
        <Wordmark />
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
