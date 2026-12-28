import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ShareCodeDisplay } from '@/components/partner/share-code-display';
import { BUTTON_TEXT } from '@/constants/theme';
import { useTheme } from '@/contexts/theme-context';
import { copyShareCode } from '@/lib/copy-share-code';
import { shareInvite } from '@/lib/share-invite';

interface PartnerCodeBoxProps {
  code: string;
  source: 'invite_nudge' | 'swipe_allowance';
  /** Share was tapped, before the share sheet opens. */
  onSharePress?: () => void;
  /** The invite was actually sent, not just the share sheet opened. */
  onShared?: () => void | Promise<void>;
  /** White box with tinted buttons, for a tinted background. Default: the reverse. */
  white?: boolean;
  shareTestID?: string;
}

/**
 * The user's partner code on a tinted box with Copy and Share under it:
 * readable for a partner sitting nearby, one tap from the invite for one who
 * isn't. Shared by the out-of-swipes screen (#921) and the invite pop-up (#823).
 */
export function PartnerCodeBox({
  code,
  source,
  onSharePress,
  onShared,
  white,
  shareTestID,
}: PartnerCodeBoxProps) {
  const { colors } = useTheme();
  const [isSharing, setIsSharing] = useState(false);

  const boxColor = white ? '#FFFFFF' : colors.primaryLight;
  const action = [styles.action, { backgroundColor: white ? colors.primaryLight : '#FFFFFF' }];
  const actionColor = white ? colors.tabActive : colors.primary;

  const handleShare = async () => {
    onSharePress?.();
    setIsSharing(true);
    const shared = await shareInvite(code, source);
    setIsSharing(false);
    if (shared) await onShared?.();
  };

  return (
    <View style={[styles.box, { backgroundColor: boxColor }]}>
      <ShareCodeDisplay code={code} source={source} />
      <View style={styles.actions}>
        <Pressable
          onPress={() => void copyShareCode(code, source)}
          accessibilityRole="button"
          accessibilityLabel="Copy"
          style={styles.actionWrap}
        >
          {({ pressed }) => (
            <View style={[action, pressed && styles.pressed]}>
              <Ionicons name="copy-outline" size={16} color={actionColor} />
              <Text style={[styles.actionText, { color: actionColor }]}>Copy</Text>
            </View>
          )}
        </Pressable>
        <Pressable
          onPress={handleShare}
          disabled={isSharing}
          accessibilityRole="button"
          accessibilityLabel="Share"
          testID={shareTestID}
          style={styles.actionWrap}
        >
          {({ pressed }) => (
            <View style={[action, pressed && styles.pressed]}>
              {isSharing ? (
                <ActivityIndicator size="small" color={actionColor} />
              ) : (
                <>
                  <Ionicons name="share-outline" size={16} color={actionColor} />
                  <Text style={[styles.actionText, { color: actionColor }]}>Share</Text>
                </>
              )}
            </View>
          )}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    borderRadius: 18,
    padding: 14,
    marginBottom: 12,
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 10,
  },
  actionWrap: {
    flex: 1,
  },
  // Settings' Copy/Share pills, coloured to stand out on the box.
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 42,
    borderRadius: 10,
  },
  actionText: BUTTON_TEXT.pill,
  pressed: {
    opacity: 0.7,
  },
});
