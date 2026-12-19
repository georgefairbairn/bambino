import type React from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { POPPINS, SANS } from '../fonts';
import { Backdrop } from '../layers/Backdrop';
import { CardName, whiteCard } from '../posts/parts';
import { ReelEndCard, easeOutBack, ramp } from '../reels/parts';
import { easeOutCubic } from '../scene';
import { HEADLINE_COLOR, TEXT } from '../theme';
import { SHORT_NAMES } from './data';
import { Effect, MusicBed, NameVoice, SHORT_SAFE, ShortHook } from './parts';

/**
 * Style A, "Say it right": names people often get wrong. Each name appears
 * spelled out, then its respelling lands as the app's voice says it. Ends on
 * a question for the comments.
 */
const SET = [SHORT_NAMES.saoirse, SHORT_NAMES.niamh, SHORT_NAMES.caoimhe, SHORT_NAMES.siobhan, SHORT_NAMES.aoife];
const PHONETIC: Record<string, string> = { Niamh: 'NEEV' };

const HOOK_OUT = 54;
const FIRST = 62;
const BEAT = 70;
const REVEAL = 26;
const start = (i: number) => FIRST + i * BEAT;
const ASK = start(SET.length);
const END = ASK + 66;
export const SAY_IT_FRAMES = END + 80;

export const SayItShort: React.FC = () => {
  const frame = useCurrentFrame();
  const hookOut = ramp(frame, HOOK_OUT, HOOK_OUT + 14);
  const index = Math.floor((frame - FIRST) / BEAT);
  const current = index >= 0 && index < SET.length ? SET[index] : null;
  const local = frame - start(Math.max(0, index));
  const cardIn = ramp(local, 0, 12, easeOutBack);
  const reveal = ramp(local, REVEAL, REVEAL + 10, easeOutCubic);
  const ask = ramp(frame, ASK, ASK + 16, easeOutCubic) * (1 - ramp(frame, END - 12, END));

  return (
    <AbsoluteFill style={{ overflow: 'hidden' }}>
      <Backdrop />
      <MusicBed volume={0.28} />

      {hookOut < 1 && (
        <ShortHook
          eyebrow="Say it right"
          title="Irish names people often get wrong"
          opacity={1 - hookOut}
          rise={-hookOut * 120}
        />
      )}

      {current && (
        <AbsoluteFill style={{ alignItems: 'center', paddingTop: SHORT_SAFE.top + 300 }}>
          <div
            style={{
              fontFamily: SANS,
              fontWeight: 600,
              fontSize: 30,
              letterSpacing: 3,
              textTransform: 'uppercase',
              color: TEXT.secondary,
            }}
          >
            {index + 1} of {SET.length}
          </div>
          <div
            style={{
              ...whiteCard,
              marginTop: 40,
              width: 820,
              padding: '80px 40px 70px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              opacity: Math.min(1, cardIn * 2),
              transform: `scale(${0.85 + cardIn * 0.15})`,
            }}
          >
            <CardName name={current.name} gender="female" size={150} />
            <div style={{ height: 150, marginTop: 48, display: 'flex', alignItems: 'center' }}>
              {reveal <= 0 ? (
                <span style={{ fontFamily: POPPINS, fontWeight: 600, fontSize: 96, color: '#D6CFE0' }}>?</span>
              ) : (
                <span
                  style={{
                    padding: '22px 48px',
                    borderRadius: 999,
                    backgroundColor: '#E7F6EF',
                    fontFamily: POPPINS,
                    fontWeight: 600,
                    fontSize: 84,
                    letterSpacing: 1,
                    color: HEADLINE_COLOR,
                    opacity: reveal,
                    transform: `translateY(${(1 - reveal) * 30}px)`,
                  }}
                >
                  {PHONETIC[current.name] ?? current.phonetic}
                </span>
              )}
            </div>
          </div>
          <div
            style={{
              marginTop: 44,
              width: 760,
              fontFamily: SANS,
              fontSize: 40,
              lineHeight: 1.35,
              color: TEXT.primary,
              textAlign: 'center',
              textWrap: 'balance',
              opacity: reveal,
            }}
          >
            {current.meaning}
          </div>
        </AbsoluteFill>
      )}

      {ask > 0 && (
        <ShortHook eyebrow="Your turn" title="Which one surprised you?" opacity={ask} rise={(1 - ask) * 60} />
      )}

      <ReelEndCard frame={frame} start={END} />

      {SET.map((n, i) => (
        <span key={n.name}>
          <Effect at={start(i)} sfx="whoosh" volume={0.35} />
          <Effect at={start(i) + REVEAL} sfx="pop" volume={0.4} />
          <NameVoice at={start(i) + REVEAL + 2} voice="uk-female" slug={n.name.toLowerCase()} />
        </span>
      ))}
    </AbsoluteFill>
  );
};
