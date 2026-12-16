import { StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { Fonts } from '@/constants/theme';
import { useTheme } from '@/contexts/theme-context';
import { isChosenClerkPhoto } from '@/convex/validation';

interface Person {
  name?: string | null;
  imageUrl?: string | null;
}

/**
 * One half of the couple: their photo when they chose one (an upload, or their
 * Google/Apple picture), otherwise their initial on a themed gradient. Never
 * Clerk's generated default avatar, which would show most couples as two
 * identical grey circles.
 */
function Avatar({
  name,
  imageUrl,
  gradient,
  size,
}: Person & { gradient: [string, string]; size: number }) {
  const circle = { width: size, height: size, borderRadius: size / 2 };
  const ring = [styles.ring, { borderRadius: size / 2 + 4 }];
  if (imageUrl && isChosenClerkPhoto(imageUrl)) {
    return (
      <View style={ring}>
        <Image source={{ uri: imageUrl }} style={circle} contentFit="cover" />
      </View>
    );
  }
  // A partner who hasn't set a name yet gets a person glyph, not a "?" — the
  // question mark reads as an error rather than as someone.
  const initial = (name ?? '').trim().charAt(0).toUpperCase();
  return (
    <View style={ring}>
      <LinearGradient
        colors={gradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[circle, styles.center]}
      >
        {initial ? (
          <Text style={[styles.initial, { fontSize: size * 0.4 }]}>{initial}</Text>
        ) : (
          <Ionicons name="person" size={size * 0.44} color="#fff" />
        )}
      </LinearGradient>
    </View>
  );
}

/** You and your partner, overlapping: used on the Premium page and the linked screen. */
export function CoupleAvatars({
  me,
  partner,
  size = 64,
}: {
  me: Person;
  partner: Person;
  size?: number;
}) {
  const { gradients } = useTheme();
  return (
    <View style={styles.pair}>
      <Avatar {...me} size={size} gradient={gradients.buttonPrimary as [string, string]} />
      <View style={{ marginLeft: -size * 0.28 }}>
        <Avatar
          {...partner}
          size={size}
          // The partner gets the shared purple accent so the two people
          // read as two (the theme's own secondary is too close to primary).
          gradient={gradients.accent as unknown as [string, string]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  pair: { flexDirection: 'row', justifyContent: 'center' },
  ring: { borderWidth: 3, borderColor: '#fff', overflow: 'hidden' },
  center: { alignItems: 'center', justifyContent: 'center' },
  initial: { fontFamily: Fonts?.title || 'Gabarito_800ExtraBold', color: '#fff' },
});
