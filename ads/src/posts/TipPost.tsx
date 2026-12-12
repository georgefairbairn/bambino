import type React from 'react';
import { AbsoluteFill } from 'remotion';
import { GABARITO, POPPINS, SANS } from '../fonts';
import { Backdrop } from '../layers/Backdrop';
import { AD_THEMES, TEXT } from '../theme';
import { TIPS, type TipsId } from './data';
import { column, stage, Eyebrow, PostTitle, whiteCard, Wordmark } from './parts';

/** A short numbered checklist on a white card. */
export const TipPost: React.FC<{ id: TipsId }> = ({ id }) => {
  const t = TIPS[id];
  return (
    <AbsoluteFill>
      <Backdrop />
      <AbsoluteFill style={column}>
        <div style={stage}>
        <Eyebrow>{t.eyebrow}</Eyebrow>
        <div style={{ marginTop: 18 }}>
          <PostTitle size={70}>{t.title}</PostTitle>
        </div>
        <div style={{ ...whiteCard, marginTop: 48, width: '100%', padding: '20px 48px' }}>
          {t.items.map((item, i) => (
            <div
              key={item.head}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 36,
                padding: '30px 0',
                borderTop: i === 0 ? 'none' : '1.5px solid #F1ECF6',
              }}
            >
              <div
                style={{
                  flexShrink: 0,
                  width: 84,
                  height: 84,
                  borderRadius: 42,
                  backgroundColor: AD_THEMES.mint.primaryLight,
                  color: AD_THEMES.mint.tabActive,
                  fontFamily: POPPINS,
                  fontWeight: 600,
                  fontSize: 42,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {i + 1}
              </div>
              <div>
                <div
                  style={{ fontFamily: GABARITO, fontWeight: 800, fontSize: 44, color: TEXT.primary }}
                >
                  {item.head}
                </div>
                <div
                  style={{
                    marginTop: 6,
                    fontFamily: SANS,
                    fontWeight: 500,
                    fontSize: 30,
                    color: TEXT.secondary,
                  }}
                >
                  {item.body}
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
