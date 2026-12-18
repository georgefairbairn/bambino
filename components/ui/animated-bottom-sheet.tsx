import { useEffect, useState, type ReactNode } from 'react';
import {
  Pressable,
  StyleSheet,
  Modal,
  Dimensions,
  Keyboard,
  Platform,
  View,
  type KeyboardEvent,
  type ViewStyle,
} from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  Easing,
  runOnJS,
} from 'react-native-reanimated';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';

// Worklets 0.10+ can't copy React Native's Keyboard object into a worklet, so
// gesture callbacks call this plain function instead of Keyboard.dismiss.
function dismissKeyboard() {
  Keyboard.dismiss();
}
const SCREEN_HEIGHT = Dimensions.get('window').height;
const DURATION = 300;
// Drag past this far, or flick faster than this, and the sheet dismisses
// instead of springing back.
const DISMISS_DISTANCE = 120;
const DISMISS_VELOCITY = 900;

interface AnimatedBottomSheetProps {
  visible: boolean;
  onClose: () => void;
  /** iOS only: fires once the sheet is fully gone, when it's safe to present a
   *  system sheet. iOS drops one presented while this is still dismissing. */
  onDismissed?: () => void;
  children: ReactNode;
  maxHeight?: string;
  backgroundColor?: string;
  style?: ViewStyle;
  /** Hide the drag grabber (and with it drag-to-dismiss). Default: shown. */
  showHandle?: boolean;
}

export function AnimatedBottomSheet({
  visible,
  onClose,
  onDismissed,
  children,
  maxHeight = '85%',
  backgroundColor = '#fff',
  style,
  showHandle = true,
}: AnimatedBottomSheetProps) {
  const backdropOpacity = useSharedValue(0);
  const sheetTranslateY = useSharedValue(SCREEN_HEIGHT);
  // Live finger offset during a drag, kept separate from sheetTranslateY so the
  // open/close animation and the drag can't fight over the same value.
  const dragY = useSharedValue(0);
  // Lift the sheet above the keyboard manually. KeyboardAvoidingView is
  // unreliable inside a <Modal> on iOS (the modal presents in a separate view
  // controller, so KAV measures the wrong origin and applies no inset), which
  // left action buttons hidden behind the keyboard on device.
  const keyboardHeight = useSharedValue(0);
  // Track keyboard visibility so a tap outside the sheet collapses the keyboard
  // first (keeping the sheet open and any typed text), instead of closing the
  // sheet. Without this, with a multiline input up there's no way to dismiss
  // the keyboard to reach the action buttons it overlaps.
  const [keyboardVisible, setKeyboardVisible] = useState(false);

  useEffect(() => {
    // iOS fires `Will*` events ahead of the keyboard animation, letting the
    // sheet rise in sync; Android only reliably reports the final frame.
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, (e: KeyboardEvent) => {
      setKeyboardVisible(true);
      keyboardHeight.value = withTiming(e.endCoordinates.height, {
        duration: e.duration || DURATION,
        easing: Easing.out(Easing.ease),
      });
    });
    const hideSub = Keyboard.addListener(hideEvent, (e: KeyboardEvent) => {
      setKeyboardVisible(false);
      keyboardHeight.value = withTiming(0, {
        duration: e.duration || DURATION,
        easing: Easing.out(Easing.ease),
      });
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
    // keyboardHeight is a stable useSharedValue ref; omitted from deps.
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (visible) {
      backdropOpacity.value = withTiming(1, {
        duration: DURATION,
        easing: Easing.out(Easing.ease),
      });
      sheetTranslateY.value = withTiming(0, {
        duration: DURATION,
        easing: Easing.out(Easing.cubic),
      });
    }
    // backdropOpacity & sheetTranslateY are stable useSharedValue refs; omitted from deps.
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  const animateOut = () => {
    Keyboard.dismiss();
    backdropOpacity.set(
      withTiming(0, {
        duration: 200,
        easing: Easing.in(Easing.ease),
      }),
    );
    sheetTranslateY.set(
      withTiming(
        SCREEN_HEIGHT,
        {
          duration: 250,
          easing: Easing.in(Easing.cubic),
        },
        (finished) => {
          if (finished) {
            runOnJS(onClose)();
          }
        },
      ),
    );
  };

  // A tap outside the sheet collapses the keyboard if it's up (keeping the
  // sheet open); only when the keyboard is already down does it close the sheet.
  const handleBackdropPress = () => {
    if (keyboardVisible) {
      Keyboard.dismiss();
    } else {
      animateOut();
    }
  };

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: backdropOpacity.value,
  }));

  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: sheetTranslateY.value + dragY.value - keyboardHeight.value }],
  }));

  // Drag-to-dismiss. Attached to the grabber only, never the whole sheet: several
  // sheets host a ScrollView or TextInput (propose, report-message), and a
  // sheet-wide pan would steal those gestures.
  const panGesture = Gesture.Pan()
    .onBegin(() => {
      if (keyboardVisible) runOnJS(dismissKeyboard)();
    })
    .onUpdate((e) => {
      // Downward only: dragging up shouldn't lift the sheet off its resting position.
      dragY.value = Math.max(0, e.translationY);
    })
    .onEnd((e) => {
      if (e.translationY > DISMISS_DISTANCE || e.velocityY > DISMISS_VELOCITY) {
        backdropOpacity.set(withTiming(0, { duration: 200, easing: Easing.in(Easing.ease) }));
        dragY.value = withTiming(
          SCREEN_HEIGHT,
          { duration: 220, easing: Easing.in(Easing.cubic) },
          (finished) => {
            if (finished) runOnJS(onClose)();
          },
        );
      } else {
        dragY.value = withTiming(0, { duration: 200, easing: Easing.out(Easing.cubic) });
      }
    });

  // Reset values when modal becomes invisible to prepare for next open
  useEffect(() => {
    if (!visible) {
      backdropOpacity.set(0);
      sheetTranslateY.set(SCREEN_HEIGHT);
      keyboardHeight.set(0);
      // Without this a drag-dismissed sheet reopens already pushed off-screen.
      dragY.value = 0;
    }
    // shared values are stable useSharedValue refs; omitted from deps.
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      onRequestClose={animateOut}
      onDismiss={onDismissed}
    >
      {/* GestureHandlerRootView is required INSIDE a RN Modal — the root one in
          app/_layout.tsx doesn't reach across the modal's separate view hierarchy,
          so without this the drag gesture silently never fires. */}
      <GestureHandlerRootView style={styles.overlay}>
        <Animated.View style={[styles.backdrop, backdropStyle]} pointerEvents="none" />

        <Pressable
          style={{ flex: 1 }}
          onPress={handleBackdropPress}
          accessibilityLabel="Close"
          accessibilityRole="button"
        />

        <Animated.View
          style={[
            styles.sheet,
            sheetStyle,
            { maxHeight: maxHeight as any, backgroundColor },
            style,
          ]}
        >
          {showHandle && (
            <GestureDetector gesture={panGesture}>
              {/* Padding widens the touch target well beyond the 4pt bar itself. */}
              <View style={styles.dragZone}>
                <View style={styles.grabber} />
              </View>
            </GestureDetector>
          )}
          {children}
        </Animated.View>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
  },
  dragZone: {
    alignItems: 'center',
    paddingTop: 12,
    paddingBottom: 12,
  },
  grabber: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#E5E7EB',
  },
});
