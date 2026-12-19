import type React from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { POPPINS, SANS } from '../fonts';
import { Backdrop } from '../layers/Backdrop';
import { CardName, whiteCard } from '../posts/parts';
import { ReelEndCard, easeOutBack, ramp } from '../reels/parts';
import { easeOutCubic } from '../scene';
import { AD_THEMES, HEADLINE_COLOR, TEXT } from '../theme';
import { SHORT_NAMES, type ShortName } from './data';
import { Effect, MusicBed, NameVoice, SHORT_SAFE, ShortHook } from './parts';

/**
 * Style C, "Pick one each": the "Do we agree?" game as a quick-fire quiz for
 * couples to play together, one pair of names every two and a half seconds.
 */
const PAIRS: readonly (readonly [ShortName, ShortName])[] = [
  [SHORT_NAMES.hazel, SHORT_NAMES.ivy],
  [SHORT_NAMES.theodore, SHORT_NAMES.henry],
  [SHORT_NAMES.margot, SHORT_NAMES.eloise],
  [SHORT_NAMES.silas, SHORT_NAMES.miles],
  [SHORT_NAMES.clara, SHORT_NAMES.isla],
];

const HOOK_OUT = 66;
const FIRST = 76;
const BEAT = 76;
const start = (i: number) => FIRST + i * BEAT;
const ASK = start(PAIRS.length);
const END = ASK + 84;
export const PICK_ONE_FRAMES = END + 80;

const gender = (n: ShortName) => (n.gender === 'male' ? 'male' : 'female');

const NameTile: React.FC<{ name: ShortName; p: number; from: number }> = ({ name, p, from }) => (
  <div
    style={{
      ...whiteCard,
      width: 760,
      height: 290,
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      opacity: Math.min(1, p * 2),
      transform: `translateX(${(1 - easeOutBack(p)) * from}px)`,
    }}
  >
    <CardName name={name.name} gender={gender(name)} size={124} />
    <div style={{ marginTop: 18, fontFamily: SANS, fontSize: 34, color: TEXT.secondary }}>{name.phonetic}</div>
  </div>
);

export const PickOneShort: React.FC = () => {
  const frame = useCurrentFrame();
  const hookOut = ramp(frame, HOOK_OUT, HOOK_OUT + 14);
  const index = Math.floor((frame - FIRST) / BEAT);
  const pair = index >= 0 && index < PAIRS.length ? PAIRS[index] : null;
  const local = frame - start(Math.max(0, index));
  const a = ramp(local, 0, 14, (t) => t);
  const b = ramp(local, 18, 32, (t) => t);
  const out = ramp(local, BEAT - 8, BEAT);
  const timer = Math.min(1, Math.max(0, (local - 32) / (BEAT - 40)));
  const ask = ramp(frame, ASK, ASK + 16, easeOutCubic) * (1 - ramp(frame, END - 12, END));

  return (
    <AbsoluteFill style={{ overflow: 'hidden' }}>
      <Backdrop />
      <MusicBed volume={0.3} />

      {hookOut < 1 && (
        <ShortHook
          eyebrow="A game for two"
          title="Pick one each. Don't think, then compare."
          opacity={1 - hookOut}
          rise={-hookOut * 120}
        />
      )}

      {pair && (
        <AbsoluteFill style={{ alignItems: 'center', paddingTop: SHORT_SAFE.top + 260, opacity: 1 - out }}>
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
            Round {index + 1} of {PAIRS.length}
          </div>
          <div style={{ marginTop: 40 }}>
            <NameTile name={pair[0]} p={a} from={-200} />
          </div>
          <div
            style={{
              margin: '26px 0',
              fontFamily: POPPINS,
              fontWeight: 600,
              fontSize: 56,
              color: HEADLINE_COLOR,
              opacity: b,
            }}
          >
            or
          </div>
          <NameTile name={pair[1]} p={b} from={200} />
          <div
            style={{
              marginTop: 56,
              width: 560,
              height: 14,
              borderRadius: 7,
              backgroundColor: 'rgba(5,150,105,0.15)',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                width: `${(1 - timer) * 100}%`,
                height: '100%',
                borderRadius: 7,
                backgroundColor: AD_THEMES.mint.primary,
              }}
            />
          </div>
        </AbsoluteFill>
      )}

      {ask > 0 && (
        <AbsoluteFill style={{ opacity: ask }}>
          <ShortHook eyebrow="Score yourselves" title="How many did you both pick?" opacity={1} rise={(1 - ask) * 60} />
          <div
            style={{
              position: 'absolute',
              top: 1180,
              left: 0,
              right: 0,
              textAlign: 'center',
              fontFamily: SANS,
              fontSize: 38,
              color: TEXT.primary,
            }}
          >
            Play the full game at bambinobaby.xyz
          </div>
        </AbsoluteFill>
      )}

      <ReelEndCard frame={frame} start={END} />

      {PAIRS.map(([x, y], i) => (
        <span key={x.name}>
          <Effect at={start(i)} sfx="pop" volume={0.3} />
          <NameVoice at={start(i) + 4} voice="us-female" slug={x.name.toLowerCase()} />
          <Effect at={start(i) + 18} sfx="pop" volume={0.3} />
          <NameVoice at={start(i) + 22} voice="us-male" slug={y.name.toLowerCase()} />
          {[0, 1, 2].map((k) => (
            <Effect key={k} at={start(i) + 44 + k * 10} sfx="tick" volume={0.35} />
          ))}
        </span>
      ))}
    </AbsoluteFill>
  );
};
