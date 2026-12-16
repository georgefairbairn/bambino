import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Fonts } from '@/constants/theme';
import { APP_REVIEWS } from '@/constants/app-reviews';

// One review per app launch (George, #686): picked when this module loads,
// so it stays the same until the app is next opened.
export const LAUNCH_REVIEW = APP_REVIEWS[Math.floor(Math.random() * APP_REVIEWS.length)];

/** A real App Store review as one quiet line of stars and quote, no box. */
export function ReviewLine() {
  if (!LAUNCH_REVIEW) return null;
  return (
    <View
      style={styles.wrap}
      accessible
      accessibilityLabel={`5 star App Store review from ${LAUNCH_REVIEW.author}: ${LAUNCH_REVIEW.text}`}
    >
      <View style={styles.stars}>
        {[0, 1, 2, 3, 4].map((i) => (
          <Ionicons key={i} name="star" size={12} color="#F59E0B" />
        ))}
      </View>
      <Text style={styles.quote}>
        “{LAUNCH_REVIEW.text}” <Text style={styles.author}>{LAUNCH_REVIEW.author}</Text>
      </Text>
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
  author: { fontStyle: 'normal', color: '#A89BB5' },
});
