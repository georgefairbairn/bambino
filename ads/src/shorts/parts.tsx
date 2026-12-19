import type React from 'react';
import { Audio, Sequence, staticFile } from 'remotion';
import { POPPINS, SANS } from '../fonts';
import { HEADLINE_COLOR, TEXT } from '../theme';

/**
 * Short videos are posted to TikTok, Instagram Reels and YouTube Shorts.
 * TikTok draws its buttons down the right edge and the caption over the
 * bottom, so words stay inside these lines (px, 1080x1920).
 */
export const SHORT_SAFE = { top: 230, bottom: 1440, left: 80, right: 160 } as const;

export type Voice = 'us-female' | 'us-male' | 'uk-female';

/** A Kokoro name clip (the app's own name voices), from public/shorts. */
export const NameVoice: React.FC<{ at: number; voice: Voice; slug: string; volume?: number }> = ({
  at,
  voice,
  slug,
  volume = 1,
}) => (
  <Sequence from={at} layout="none">
    <Audio src={staticFile(`shorts/${voice}-${slug}.m4a`)} volume={volume} />
  </Sequence>
);

export type Sfx = 'whoosh' | 'pop' | 'tick' | 'chime';

export const Effect: React.FC<{ at: number; sfx: Sfx; volume?: number }> = ({ at, sfx, volume = 0.6 }) => (
  <Sequence from={at} layout="none">
    <Audio src={staticFile(`shorts/sfx/${sfx}.wav`)} volume={volume} />
  </Sequence>
);

/** The soft plucked bed under every short; original, so no music rights. */
export const MusicBed: React.FC<{ volume?: number }> = ({ volume = 0.3 }) => (
  <Audio src={staticFile('shorts/sfx/bed.m4a')} volume={volume} />
);

export const ShortHook: React.FC<{ eyebrow: string; title: string; opacity: number; rise: number }> = ({
  eyebrow,
  title,
  opacity,
  rise,
}) => (
  <div
    style={{
      position: 'absolute',
      inset: 0,
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      padding: `0 ${SHORT_SAFE.right}px 200px ${SHORT_SAFE.right}px`,
      opacity,
      transform: `translateY(${rise}px)`,
    }}
  >
    <div
      style={{
        fontFamily: SANS,
        fontWeight: 600,
        fontSize: 32,
        letterSpacing: 3,
        textTransform: 'uppercase',
        color: TEXT.secondary,
      }}
    >
      {eyebrow}
    </div>
    <div
      style={{
        marginTop: 28,
        fontFamily: POPPINS,
        fontWeight: 600,
        fontSize: 88,
        lineHeight: 1.1,
        letterSpacing: -1.5,
        color: HEADLINE_COLOR,
        textAlign: 'center',
        textWrap: 'balance',
      }}
    >
      {title}
    </div>
  </div>
);
