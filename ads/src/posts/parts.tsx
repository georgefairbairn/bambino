import type React from 'react';
import { ALFA_SLAB_ONE, GABARITO, POPPINS, SANS } from '../fonts';
import { AD_THEMES, CARD, HEADLINE_COLOR, TEXT, UNDERLINE_COLORS } from '../theme';
import type { Gender } from './data';

/** The headline every post opens with: Poppins in the App Store green. */
export const PostTitle: React.FC<{ children: React.ReactNode; size?: number }> = ({
  children,
  size = 64,
}) => (
  <div
    style={{
      fontFamily: POPPINS,
      fontWeight: 600,
      fontSize: size,
      lineHeight: 1.12,
      letterSpacing: -1,
      color: HEADLINE_COLOR,
      textAlign: 'center',
      textWrap: 'balance',
    }}
  >
    {children}
  </div>
);

/** Small grey line above or below a title. */
export const Eyebrow: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div
    style={{
      fontFamily: SANS,
      fontWeight: 600,
      fontSize: 28,
      letterSpacing: 2,
      textTransform: 'uppercase',
      color: TEXT.secondary,
    }}
  >
    {children}
  </div>
);

/** A name set like the swipe card: Gabarito over its gender underline. */
export const CardName: React.FC<{ name: string; gender: Gender | 'neutral'; size: number }> = ({
  name,
  gender,
  size,
}) => (
  <span style={{ position: 'relative', display: 'inline-block' }}>
    <span
      style={{
        position: 'relative',
        zIndex: 1,
        fontFamily: GABARITO,
        fontWeight: 800,
        fontSize: size,
        lineHeight: 1.05,
        color: CARD.nameColor,
      }}
    >
      {name}
    </span>
    <span
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: size * 0.04,
        height: Math.max(CARD.underlineHeight, size * 0.08),
        borderRadius: 6,
        backgroundColor: UNDERLINE_COLORS[gender],
      }}
    />
  </span>
);

export const whiteCard: React.CSSProperties = {
  backgroundColor: CARD.backgroundColor,
  borderRadius: 32,
  boxShadow: '0 24px 48px rgba(45,27,78,0.10), 0 6px 14px rgba(45,27,78,0.06)',
  boxSizing: 'border-box',
};

/** The lowercase wordmark that signs off every post. */
export const Wordmark: React.FC = () => (
  <div
    style={{
      fontFamily: ALFA_SLAB_ONE,
      fontSize: 48,
      lineHeight: 1,
      color: AD_THEMES.mint.primary,
    }}
  >
    bambino
  </div>
);

export const column: React.CSSProperties = {
  flexDirection: 'column',
  alignItems: 'center',
  padding: '72px 64px 44px',
};

/** Centres a post's content in the space above the wordmark. */
export const stage: React.CSSProperties = {
  flex: 1,
  width: '100%',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  paddingBottom: 40,
};
