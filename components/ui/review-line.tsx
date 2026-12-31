import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Fonts } from '@/constants/theme';
import { APP_REVIEWS } from '@/constants/app-reviews';

// One review per app launch (George, #686): picked when this module loads,
// so it stays the same until the app is next opened.
export const LAUNCH_REVIEW = APP_REVIEWS[Math.floor(Math.random() * APP_REVIEWS.length)];

/**
 * A real App Store review as one quiet line of stars and quote, no box.
 * `stacked` is the roomier version, with the author on a line of its own.
 */
export function ReviewLine({ stacked = false }: { stacked?: boolean }) {
  if (!LAUNCH_REVIEW) return null;
  return (
    <View
      style={styles.wrap}
      accessible
      accessibilityLabel={`5 star App Store review from ${LAUNCH_REVIEW.author}: ${LAUNCH_REVIEW.text}`}
    >
      <View style={styles.stars}>
        {[0, 1, 2, 3, 4].map((i) => (
          <Ionicons key={i} name="star" size={stacked ? 14 : 12} color="#F59E0B" />
        ))}
      </View>
      {stacked ? (
        <>
          <Text style={[styles.quote, styles.quoteStacked]}>“{LAUNCH_REVIEW.text}”</Text>
          <Text style={styles.authorStacked}>{LAUNCH_REVIEW.author}, App Store</Text>
        </>
      ) : (
        <Text style={styles.quote}>
          “{LAUNCH_REVIEW.text}” <Text style={styles.author}>{LAUNCH_REVIEW.author}</Text>
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', paddingHorizontal: 8, marginBottom: 2 },
  stars: { flexDirection: 'row', gap: 2, marginBottom: 3 },
  quote: {
    fontFamily: Fonts?.sans,
    fontSize: 13,
    lineHeight: 18,
    fontStyle: 'italic',
    color: '#4B3B5E',
    textAlign: 'center',
  },
  quoteStacked: { fontSize: 14, lineHeight: 20, fontStyle: 'normal' },
  authorStacked: { fontFamily: Fonts?.sans, fontSize: 13, color: '#6B5B7B', marginTop: 4 },
  author: { fontStyle: 'normal', color: '#A89BB5' },
});
