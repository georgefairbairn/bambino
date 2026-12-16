import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from 'convex/react';
import { api } from '@/convex/_generated/api';
import { Fonts } from '@/constants/theme';
import { useTheme } from '@/contexts/theme-context';
import { CoupleAvatars } from '@/components/ui/couple-avatars';

/**
 * "You're linked with Sam" in onboarding: the couple's avatars, the partner's
 * name and the link bonus (when this link earned one), with a tick. Shown on the "works best with two" step
 * once a code is entered (or the partner links), and after joining with a code.
 */
export function LinkedRow() {
  const { colors } = useTheme();
  const me = useQuery(api.users.getCurrentUser);
  const partnerInfo = useQuery(api.partners.getPartnerInfo);
  const celebration = useQuery(api.partners.getLinkCelebration);
  const bonus = celebration?.bonusSwipes ?? 0;
  const partner = partnerInfo?.partner;
  const first = partner?.name?.trim().split(/\s+/)[0];

  return (
    <View
      style={[styles.row, { borderColor: colors.primary }]}
      accessible
      accessibilityLabel={`You're linked with ${first ?? 'your partner'}`}
      testID="onboarding-linked"
    >
      <CoupleAvatars
        size={36}
        me={{ name: me?.name, imageUrl: me?.imageUrl }}
        partner={{ name: partner?.name, imageUrl: partner?.imageUrl }}
      />
      <View style={styles.text}>
        <Text style={styles.title}>You&apos;re linked with {first ?? 'your partner'}</Text>
        {bonus > 0 && <Text style={styles.detail}>{bonus} extra swipes each, added</Text>}
      </View>
      <Ionicons name="checkmark-circle" size={26} color={colors.primary} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#fff',
    borderWidth: 2,
    borderRadius: 18,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  text: { flex: 1 },
  title: { fontFamily: Fonts?.sans, fontSize: 16, fontWeight: '700', color: '#2D1B4E' },
  detail: { fontFamily: Fonts?.sans, fontSize: 13.5, color: '#6B5B7B', marginTop: 1 },
});
