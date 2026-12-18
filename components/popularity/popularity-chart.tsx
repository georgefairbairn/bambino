import { useState, useEffect } from 'react';
import { View, Text, StyleSheet, Animated } from 'react-native';
import { LineChart } from 'react-native-gifted-charts';
import { useQuery } from 'convex/react';
import { api } from '@/convex/_generated/api';
import { LATEST_SSA_YEAR } from '@/convex/nameData';
import { Ionicons } from '@expo/vector-icons';
import { Fonts } from '@/constants/theme';
import { useTheme } from '@/contexts/theme-context';
import { LoadingIndicator } from '@/components/ui/loading-indicator';
import type { PopularityCountry } from '@/constants/countries';
import { YearRangeSelector, YearRange } from './year-range-selector';

type Gender = 'male' | 'female' | 'neutral';

interface PopularityChartProps {
  name: string;
  gender: Gender;
  /** Look at this country's data (the sheet's country tabs). Default: the user's setting. */
  country?: PopularityCountry;
}

const GENDER_COLORS: Record<Gender, { line: string; gradient: string }> = {
  male: { line: '#7CB9E8', gradient: 'rgba(124, 185, 232, 0.2)' },
  female: { line: '#FF8FAB', gradient: 'rgba(255, 143, 171, 0.2)' },
  neutral: { line: '#C4A7E7', gradient: 'rgba(196, 167, 231, 0.2)' },
};

const END_YEAR = LATEST_SSA_YEAR;
const CHART_HEIGHT = 180;

function getStartYear(range: YearRange): number | undefined {
  switch (range) {
    case '20':
      return END_YEAR - 19;
    case '50':
      return END_YEAR - 49;
    case 'all':
      return undefined;
  }
}

export function PopularityChart({ name, gender, country }: PopularityChartProps) {
  const { colors: themeColors } = useTheme();
  const [yearRange, setYearRange] = useState<YearRange>('50');
  const [tooltipData, setTooltipData] = useState<{ year: number; rank: number } | null>(null);
  // Picking a range clears the tooltip (it pointed at a year in the old range).
  const selectRange = (range: YearRange) => {
    setYearRange(range);
    setTooltipData(null);
  };
  const [chartOpacity] = useState(() => new Animated.Value(1));
  const [hasLoaded, setHasLoaded] = useState(false);
  const [cachedData, setCachedData] = useState<{ year: number; rank: number; count: number }[]>([]);
  // Tracks whether we've auto-widened the range for this name because the
  // narrower default returned no data. Prevents fighting the user if they
  // later choose a narrow range manually.
  const [hasAutoExpanded, setHasAutoExpanded] = useState(false);
  // Set once 'all' comes back empty: the name has no data here at all, so the
  // year buttons go away (#534). Switching years then could only flicker
  // between a spinner and the same empty state.
  const [noDataAtAll, setNoDataAtAll] = useState(false);

  const startYear = getStartYear(yearRange);

  const popularityData = useQuery(api.popularity.getNamePopularity, {
    name,
    gender,
    startYear,
    endYear: END_YEAR,
    ...(country ? { country } : {}),
  });

  // State is adjusted during render (not in effects) so the chart never
  // paints a frame with stale state (#508).
  const subject = `${name}|${gender}|${country ?? ''}`;
  const [prevSubject, setPrevSubject] = useState(subject);
  if (prevSubject !== subject) {
    // Reset when the name or the country being looked at changes. On a
    // country switch the old line stays up, faded, until the new country's
    // data arrives, instead of blanking to a spinner and back (#773).
    const sameName = prevSubject.split('|').slice(0, 2).join('|') === `${name}|${gender}`;
    setPrevSubject(subject);
    setHasAutoExpanded(false);
    if (!sameName) setCachedData([]);
    setNoDataAtAll(false);
    setYearRange('50');
    setTooltipData(null);
  } else if (popularityData !== undefined) {
    if (!hasLoaded) setHasLoaded(true);
    if (popularityData.length > 0) {
      // Cache the latest valid data so we can keep rendering during transitions
      if (popularityData !== cachedData) setCachedData(popularityData);
    } else if (!hasAutoExpanded && yearRange !== 'all') {
      // If the default narrow window returned nothing, auto-widen to 'all'
      // once so names whose data ends before the 50-year window still show a chart.
      setHasAutoExpanded(true);
      setYearRange('all');
    } else if (yearRange === 'all' && !noDataAtAll) {
      setNoDataAtAll(true);
    }
  }

  // Fade out when range changes, fade in when data arrives
  useEffect(() => {
    if (popularityData === undefined && hasLoaded) {
      // Data is loading after a range change — fade out
      Animated.timing(chartOpacity, {
        toValue: 0.3,
        duration: 150,
        useNativeDriver: true,
      }).start();
    } else if (popularityData !== undefined) {
      // Data arrived — fade in
      Animated.timing(chartOpacity, {
        toValue: 1,
        duration: 250,
        useNativeDriver: true,
      }).start();
    }
  }, [popularityData, hasLoaded, chartOpacity]);

  // Don't render for neutral gender
  if (gender === 'neutral') {
    return null;
  }

  // No data in this country for any year: one calm empty state, no buttons.
  if (noDataAtAll) {
    return (
      <View style={[styles.container, { backgroundColor: themeColors.surfaceSubtle }]}>
        <Text style={styles.title}>Popularity Over Time</Text>
        {/* Same height as the chart, so switching country doesn't resize the sheet. */}
        <View
          style={styles.hidden}
          pointerEvents="none"
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
        >
          <YearRangeSelector selected={yearRange} onSelect={() => {}} />
        </View>
        <View style={styles.tooltipContainer}>
          <Text style={styles.tooltipPlaceholder}> </Text>
        </View>
        <View style={styles.chartArea}>
          <Ionicons name="analytics" size={32} color="#A89BB5" />
          <Text style={styles.emptyText}>No historical data available</Text>
        </View>
      </View>
    );
  }

  // Loading with nothing to show yet: the first load, or a range change
  // before any data has arrived. Keep the box (never return null) so the
  // sheet doesn't jump.
  const aboutToWiden =
    popularityData !== undefined &&
    popularityData.length === 0 &&
    !hasAutoExpanded &&
    yearRange !== 'all';
  if (aboutToWiden || (popularityData === undefined && (!hasLoaded || cachedData.length === 0))) {
    return (
      <View style={[styles.container, { backgroundColor: themeColors.surfaceSubtle }]}>
        <Text style={styles.title}>Popularity Over Time</Text>
        <YearRangeSelector selected={yearRange} onSelect={selectRange} />
        <View style={styles.tooltipContainer}>
          <Text style={styles.tooltipPlaceholder}> </Text>
        </View>
        <View style={styles.chartArea}>
          <LoadingIndicator size="small" />
        </View>
      </View>
    );
  }

  // No data state
  if (popularityData !== undefined && popularityData.length === 0) {
    return (
      <View style={[styles.container, { backgroundColor: themeColors.surfaceSubtle }]}>
        <Text style={styles.title}>Popularity Over Time</Text>
        <YearRangeSelector selected={yearRange} onSelect={selectRange} />
        <View style={styles.tooltipContainer}>
          <Text style={styles.tooltipPlaceholder}> </Text>
        </View>
        <View style={styles.chartArea}>
          <Ionicons name="analytics" size={32} color="#A89BB5" />
          <Text style={styles.emptyText}>No data for these years</Text>
        </View>
      </View>
    );
  }

  // Use current data, fall back to cached data during transitions
  const rawData = popularityData && popularityData.length > 0 ? popularityData : cachedData;
  if (rawData.length === 0) return null;

  // Downsample large datasets (All Time) to ~50 points for readable labels
  const MAX_POINTS = 50;
  const step = Math.ceil(rawData.length / MAX_POINTS);
  const data =
    rawData.length > MAX_POINTS
      ? rawData.filter((_, i) => i % step === 0 || i === rawData.length - 1)
      : rawData;

  // Find max rank for inverting (so rank 1 appears at top)
  const maxRank = Math.max(...data.map((d) => d.rank));
  const minRank = Math.min(...data.map((d) => d.rank));

  // Transform data - invert rank so lower rank appears higher
  // Show ~4-5 year labels at even intervals with full 4-digit years
  const labelCount = Math.min(5, data.length);
  const labelInterval = Math.max(1, Math.floor((data.length - 1) / (labelCount - 1)));
  const chartData = data.map((d, index) => ({
    value: maxRank - d.rank + 1,
    label: index % labelInterval === 0 || index === data.length - 1 ? String(d.year) : '',
  }));

  // The chart reports the index into what it draws (the downsampled data).
  const handleDataPointPress = (_item: { value: number; label?: string }, index: number) => {
    const d = data[index];
    if (d) setTooltipData({ year: d.year, rank: d.rank });
  };

  // Calculate spacing based on data length and available width
  const chartWidth = 280;
  const spacing = chartData.length > 1 ? chartWidth / (chartData.length - 1) : chartWidth;

  // If we auto-expanded because the narrow window was empty, surface a
  // subtitle so the user understands why they're seeing older data.
  const latestDataYear = data[data.length - 1]?.year;
  const showAutoExpandSubtitle =
    hasAutoExpanded &&
    yearRange === 'all' &&
    latestDataYear !== undefined &&
    latestDataYear < END_YEAR - 19;

  return (
    <View style={[styles.container, { backgroundColor: themeColors.surfaceSubtle }]}>
      <Text style={styles.title}>Popularity Over Time</Text>
      {showAutoExpandSubtitle ? (
        <Text style={styles.subtitle}>Most recent data: {latestDataYear}</Text>
      ) : null}

      <YearRangeSelector selected={yearRange} onSelect={selectRange} />

      {/* Fixed-height tooltip area to prevent layout shift */}
      <View style={styles.tooltipContainer}>
        {tooltipData ? (
          <Text style={styles.tooltipText}>
            {tooltipData.year}: #{tooltipData.rank}
          </Text>
        ) : (
          <Text style={styles.tooltipPlaceholder}> </Text>
        )}
      </View>

      <Animated.View style={[styles.chartArea, { opacity: chartOpacity }]}>
        <View style={styles.chartRow}>
          {/* Y-axis label */}
          <View style={styles.yAxisLabelContainer}>
            <Text style={[styles.axisTitle, styles.yAxisLabel]}>Rank</Text>
          </View>
          <View style={styles.chartWrapper}>
            <LineChart
              data={chartData}
              width={chartWidth}
              height={CHART_HEIGHT}
              color={GENDER_COLORS[gender].line}
              thickness={2}
              curved
              areaChart
              startFillColor={GENDER_COLORS[gender].gradient}
              endFillColor="transparent"
              startOpacity={0.4}
              endOpacity={0}
              initialSpacing={10}
              endSpacing={10}
              spacing={spacing}
              hideDataPoints
              onPress={handleDataPointPress}
              yAxisTextStyle={styles.axisLabel}
              xAxisLabelTextStyle={styles.axisLabel}
              yAxisThickness={0}
              xAxisThickness={1}
              xAxisColor={themeColors.border}
              labelsExtraHeight={20}
              rulesColor={themeColors.surfaceSubtle}
              rulesType="dashed"
              noOfSections={4}
              maxValue={maxRank - minRank + 1}
              formatYLabel={(value: string) => {
                const numValue = parseFloat(value);
                const rank = maxRank - numValue + 1;
                return `#${Math.round(rank)}`;
              }}
              disableScroll
              isAnimated={false}
            />
          </View>
        </View>
        {/* X-axis label */}
        <Text style={styles.axisTitle}>Year</Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: 12,
    padding: 16,
    gap: 12,
  },
  title: {
    fontSize: 9,
    fontWeight: '700',
    color: '#A89BB5',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 11,
    color: '#A89BB5',
    textAlign: 'center',
    marginTop: -8,
  },
  chartArea: {
    height: CHART_HEIGHT + 70,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 4,
  },
  chartRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  yAxisLabelContainer: {
    width: 16,
    height: CHART_HEIGHT,
    justifyContent: 'center',
    alignItems: 'center',
  },
  yAxisLabel: {
    transform: [{ rotate: '-90deg' }],
    width: 50,
  },
  chartWrapper: {
    alignItems: 'center',
    flex: 1,
  },
  emptyText: {
    fontSize: 14,
    fontFamily: Fonts?.sans,
    color: '#A89BB5',
  },
  tooltipContainer: {
    alignItems: 'center',
    height: 20,
    justifyContent: 'center',
  },
  tooltipText: {
    fontSize: 14,
    fontFamily: Fonts?.sans,
    color: '#2D1B4E',
    fontWeight: '600',
  },
  hidden: {
    opacity: 0,
  },
  tooltipPlaceholder: {
    fontSize: 14,
  },
  axisLabel: {
    fontSize: 10,
    fontFamily: Fonts?.sans,
    color: '#6B5B7B',
  },
  axisTitle: {
    fontSize: 10,
    fontFamily: Fonts?.sans,
    color: '#A89BB5',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    textAlign: 'center',
  },
});
