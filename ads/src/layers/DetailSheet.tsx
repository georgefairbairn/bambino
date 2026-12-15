import type React from 'react';
import { DEVICE_H, DEVICE_W } from '../device';
import { SHEET } from '../geometry';
import { GABARITO, SANS } from '../fonts';
import { type MatchedName, getPeak, getTier, getTrend } from '../names';
import { type Screen } from '../scene';
import { AD_THEMES, type AdTheme, TEXT, TREND_STYLE } from '../theme';
import { Icon } from './Icon';
import { PopularityChart } from './PopularityChart';

type Detail = Extract<Screen, { kind: 'detail' }>;

const tileLabel: React.CSSProperties = {
  fontFamily: SANS,
  fontSize: 9,
  fontWeight: 700,
  color: TEXT.muted,
  textTransform: 'uppercase',
  letterSpacing: 0.8,
};

const ordinal = (n: number) => {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] ?? s[v] ?? s[0]}`;
};

/**
 * The popularity sheet a card's RANK / TREND row opens. Tier, peak, ranked
 * total and chart all come from the matched name, so a cast variant can't
 * show one name's rank beside another name's history.
 */
const TABS = [
  { flag: '\u{1F1FA}\u{1F1F8}', label: 'US' },
  { flag: '\u{1F1EC}\u{1F1E7}', label: 'UK' },
  { flag: '\u{1F1E6}\u{1F1FA}', label: 'AU' },
] as const;

/**
 * components/popularity/country-tabs.tsx: a segmented control, US / UK / AU,
 * whose white pill slides from US to UK as `slide` goes 0 → 1.
 */
const CountryTabs: React.FC<{ slide: number; theme: AdTheme; hasAu: boolean }> = ({
  slide,
  theme,
  hasAu,
}) => {
  const inner = DEVICE_W - SHEET.paddingX * 2 - 8;
  const w = inner / 3;
  return (
    <div
      style={{
        position: 'relative',
        display: 'flex',
        height: SHEET.tabs.h,
        padding: 4,
        borderRadius: 12,
        backgroundColor: AD_THEMES[theme].surfaceSubtle,
        boxSizing: 'border-box',
      }}
    >
      <div
        style={{
          position: 'absolute',
          top: 4,
          left: 4 + slide * w,
          width: w,
          height: SHEET.tabs.h - 8,
          borderRadius: 8,
          backgroundColor: '#FFFFFF',
          boxShadow: '0 2px 4px rgba(0,0,0,0.1)',
        }}
      />
      {TABS.map((t, i) => {
        const selected = Math.round(slide) === i;
        // A name with no Australian data (Esme) gets the AU tab greyed out, as in the app.
        const off = t.label === 'AU' && !hasAu;
        return (
          <div
            key={t.label}
            style={{
              position: 'relative',
              flex: 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 5,
              opacity: off ? 0.35 : 1,
            }}
          >
            <span style={{ fontSize: 15 }}>{t.flag}</span>
            <span
              style={{
                fontFamily: SANS,
                fontSize: 14,
                fontWeight: 600,
                color: selected ? TEXT.primary : TEXT.secondary,
              }}
            >
              {t.label}
            </span>
          </div>
        );
      })}
    </div>
  );
};

export const DetailSheet: React.FC<{
  screen: Detail;
  name: MatchedName;
  theme: AdTheme;
  progress: number;
}> = ({ screen, name, theme, progress }) => {
  const colors = AD_THEMES[theme];
  const data = screen.country === 'gb' ? name.uk : screen.country === 'au' && name.au ? name.au : name;
  const peak = getPeak(data.history);
  const tier = getTier(data.rank);
  const trend = getTrend(data.history.slice(-10).map(([, r]) => r));
  const top = SHEET.top + (1 - progress) * DEVICE_H;

  return (
    <>
      <div style={{ position: 'absolute', inset: 0, backgroundColor: `rgba(0,0,0,${0.35 * progress})` }} />
      <div
        style={{
          position: 'absolute',
          left: 0,
          top,
          width: DEVICE_W,
          height: DEVICE_H,
          backgroundColor: '#FFFFFF',
          borderTopLeftRadius: 24,
          borderTopRightRadius: 24,
          boxShadow: '0 -4px 20px rgba(0,0,0,0.08)',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            position: 'absolute',
            left: (DEVICE_W - 40) / 2,
            top: 8,
            width: 40,
            height: 5,
            borderRadius: 3,
            backgroundColor: '#E5E7EB',
          }}
        />
        <div style={{ position: 'absolute', right: SHEET.paddingX, top: 22 }}>
          <Icon name="close" size={24} color={TEXT.secondary} />
        </div>

        <div
          style={{
            position: 'absolute',
            left: SHEET.paddingX,
            right: SHEET.paddingX,
            top: SHEET.contentTop - screen.scroll,
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
          }}
        >
          <CountryTabs slide={screen.tabSlide} theme={theme} hasAu={Boolean(name.au)} />
          <div
            style={{
              display: 'flex',
              alignItems: 'stretch',
              gap: 16,
              padding: '16px 20px',
              borderRadius: 16,
              backgroundColor: colors.surfaceSubtle,
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', minWidth: 80 }}>
              <span style={{ ...tileLabel, marginBottom: 2 }}>Rank</span>
              <span style={{ fontFamily: GABARITO, fontWeight: 800, fontSize: 36, lineHeight: '40px', color: TEXT.primary }}>
                #{data.rank}
              </span>
            </div>
            <div style={{ width: 1, height: 48, alignSelf: 'center', backgroundColor: '#E0D8E8' }} />
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
              <span
                style={{
                  padding: '5px 12px',
                  borderRadius: 12,
                  marginBottom: 4,
                  background: `linear-gradient(135deg, ${tier.gradient[0]}, ${tier.gradient[1]})`,
                  fontFamily: SANS,
                  fontSize: 11,
                  fontWeight: 700,
                  color: '#FFFFFF',
                  letterSpacing: 0.3,
                  textTransform: 'uppercase',
                }}
              >
                {tier.label}
              </span>
              <span style={{ fontFamily: SANS, fontSize: 11, color: TEXT.secondary, textAlign: 'center' }}>
                Ranked {ordinal(data.rank)} out of {data.rankedOutOf.toLocaleString('en-US')} names
              </span>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8 }}>
            <div style={{ flex: 1, borderRadius: 10, padding: '10px 8px', textAlign: 'center', backgroundColor: colors.surfaceSubtle }}>
              <div style={tileLabel}>Peak Year</div>
              <div style={{ fontFamily: SANS, fontSize: 15, fontWeight: 700, color: TEXT.primary, marginTop: 3 }}>
                {peak[0]}{' '}
                <span style={{ fontSize: 12, fontWeight: 500, color: TEXT.secondary }}>(#{peak[1]})</span>
              </div>
            </div>
            <div style={{ flex: 1, borderRadius: 10, padding: '10px 8px', textAlign: 'center', backgroundColor: colors.surfaceSubtle }}>
              <div style={tileLabel}>5 Year Trend</div>
              {trend && (
                <div style={{ fontFamily: SANS, fontSize: 15, fontWeight: 700, color: TREND_STYLE[trend].color, marginTop: 3 }}>
                  {trend === 'rising' ? 'Rising' : trend === 'falling' ? 'Falling' : 'Steady'} {TREND_STYLE[trend].arrow}
                </div>
              )}
            </div>
          </div>

          <PopularityChart
            key={screen.country}
            series={data.history}
            gender={name.gender}
            theme={theme}
            progress={screen.chart}
          />
        </div>
      </div>
    </>
  );
};
