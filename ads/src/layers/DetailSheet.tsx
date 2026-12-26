import type React from 'react';
import { DEVICE_H, DEVICE_W } from '../device';
import { COUNTRY_LIST, SHEET } from '../geometry';
import { GABARITO, SANS } from '../fonts';
import { type MatchedName, getPeak, getTier, getTrend } from '../names';
import { type CountryRank, type Screen } from '../scene';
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

/** components/popularity/country-picker.tsx: the row that says whose numbers these are. */
const CountryRow: React.FC<{ current: CountryRank; theme: AdTheme }> = ({ current, theme }) => (
  <div
    style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      height: SHEET.tabs.h,
      padding: '0 14px',
      borderRadius: 12,
      backgroundColor: AD_THEMES[theme].surfaceSubtle,
      boxSizing: 'border-box',
    }}
  >
    <span style={{ ...tileLabel, fontSize: 12, letterSpacing: 0.6 }}>Popularity in</span>
    <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
      <span style={{ fontSize: 16 }}>{current.flag}</span>
      <span style={{ fontFamily: SANS, fontSize: 15, fontWeight: 700, color: TEXT.primary }}>{current.label}</span>
      <Icon name="chevronDown" size={18} color={TEXT.secondary} />
    </span>
  </div>
);

/** The list that row opens, with this name's newest rank in every country. */
const CountryList: React.FC<{
  open: number;
  ranks: readonly CountryRank[];
  selected: CountryRank['code'];
  theme: AdTheme;
}> = ({ open, ranks, selected, theme }) => {
  const colors = AD_THEMES[theme];
  return (
    <>
      <div style={{ position: 'absolute', inset: 0, backgroundColor: `rgba(0,0,0,${0.5 * open})` }} />
      <div
        style={{
          position: 'absolute',
          left: 0,
          top: COUNTRY_LIST.top + (1 - open) * (DEVICE_H - COUNTRY_LIST.top),
          width: DEVICE_W,
          height: DEVICE_H - COUNTRY_LIST.top,
          backgroundColor: '#FFFFFF',
          borderTopLeftRadius: 24,
          borderTopRightRadius: 24,
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            position: 'absolute',
            left: (DEVICE_W - 40) / 2,
            top: 30,
            width: 40,
            height: 4,
            borderRadius: 2,
            backgroundColor: '#E5E7EB',
          }}
        />
        <div style={{ position: 'absolute', left: COUNTRY_LIST.paddingX, top: 46 }}>
          <div style={{ fontFamily: GABARITO, fontWeight: 800, fontSize: 24, lineHeight: '30px', color: TEXT.primary }}>
            Popularity in
          </div>
          <div style={{ marginTop: 4, fontFamily: SANS, fontSize: 15, lineHeight: '21px', color: TEXT.secondary }}>
            See how this name ranks in each country.
          </div>
        </div>
        {ranks.map((r, i) => {
          const on = r.code === selected;
          return (
            <div
              key={r.code}
              style={{
                position: 'absolute',
                left: COUNTRY_LIST.paddingX,
                right: COUNTRY_LIST.paddingX,
                top: COUNTRY_LIST.firstRow + i * (COUNTRY_LIST.rowH + COUNTRY_LIST.rowGap),
                height: COUNTRY_LIST.rowH,
                boxSizing: 'border-box',
                display: 'flex',
                alignItems: 'center',
                gap: 14,
                padding: '0 14px',
                borderRadius: 16,
                border: `1.5px solid ${on ? colors.primary : '#E4DDEC'}`,
                backgroundColor: on ? colors.surfaceSubtle : '#FFFFFF',
              }}
            >
              <span style={{ fontSize: 26 }}>{r.flag}</span>
              <div style={{ flex: 1, fontFamily: SANS }}>
                <div style={{ fontSize: 16, fontWeight: 700, color: TEXT.primary }}>{r.label}</div>
                <div style={{ marginTop: 2, fontSize: 13, color: TEXT.secondary }}>
                  #{r.rank.toLocaleString('en-US')} in {r.year}
                </div>
              </div>
              <div
                style={{
                  width: 24,
                  height: 24,
                  boxSizing: 'border-box',
                  borderRadius: 12,
                  border: `2px solid ${on ? colors.primary : '#C9BED6'}`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {on && <div style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: colors.primary }} />}
              </div>
            </div>
          );
        })}
      </div>
    </>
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
          {screen.picker ? (
            <CountryRow current={screen.picker.ranks.find((r) => r.code === screen.country)!} theme={theme} />
          ) : (
            <CountryTabs slide={screen.tabSlide} theme={theme} hasAu={Boolean(name.au)} />
          )}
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
      {screen.picker && screen.picker.open > 0 && (
        <CountryList {...screen.picker} selected={screen.country} theme={theme} />
      )}
    </>
  );
};
