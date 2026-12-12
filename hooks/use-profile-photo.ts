import { useState, useCallback } from 'react';
import { Alert } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as Sentry from '@sentry/react-native';
import { isClerkAPIResponseError } from '@clerk/clerk-expo';
import type { UserResource } from '@clerk/types';

export function useProfilePhoto(user: UserResource | null | undefined) {
  const [isUploading, setIsUploading] = useState(false);

  const pickAndUploadImage = useCallback(async () => {
    if (!user) return;

    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert(
        'Allow photo access',
        'To choose a profile photo, let Bambino use your photos in Settings.',
      );
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.7,
      base64: true,
    });

    if (result.canceled) return;

    const asset = result.assets[0];
    // ImagePicker can return no asset (multi-pick race) or an asset with no
    // base64 — HEIC images are the common offender, where encoding fails. Bail
    // with an actionable message instead of sending `base64,undefined` to Clerk
    // and trapping the user in a retry loop (#180).
    if (!asset || !asset.base64) {
      Alert.alert("Couldn't open that photo", 'Try a different one.');
      Sentry.captureMessage('Profile photo: missing asset or base64', {
        level: 'warning',
        extra: {
          hasAssets: !!result.assets,
          length: result.assets?.length,
          assetKeys: asset ? Object.keys(asset) : null,
        },
      });
      return;
    }

    const mimeType = asset.mimeType ?? 'image/jpeg';
    setIsUploading(true);
    try {
      await user.setProfileImage({
        file: `data:${mimeType};base64,${asset.base64}`,
      });
    } catch (error: unknown) {
      Sentry.captureException(error);
      // #205: narrow with Clerk's type guard instead of `as any`, so the shape
      // we read is type-checked and Clerk API drift surfaces at compile time.
      if (isClerkAPIResponseError(error)) {
        const code = error.errors[0]?.code;
        if (__DEV__) {
          console.error('Profile photo upload failed (Clerk API error):', {
            status: error.status,
            code,
            longMessage: error.errors[0]?.longMessage,
          });
        }
        Alert.alert(
          "Couldn't update your photo",
          code === 'image_too_large'
            ? 'That photo is too large. Try a smaller one.'
            : 'Check your connection and try again.',
        );
      } else {
        if (__DEV__) {
          console.error('Profile photo upload failed:', error);
        }
        Alert.alert("Couldn't update your photo", 'Check your connection and try again.');
      }
    } finally {
      setIsUploading(false);
    }
  }, [user]);

  const removePhoto = useCallback(async () => {
    if (!user) return;

    setIsUploading(true);
    try {
      await user.setProfileImage({ file: null });
    } catch (error: unknown) {
      // #205: typed catch — the message is generic, so we only need Sentry to
      // capture the (unknown) error; no `as any` shape access required.
      Sentry.captureException(error);
      Alert.alert("Couldn't remove your photo", 'Check your connection and try again.');
    } finally {
      setIsUploading(false);
    }
  }, [user]);

  return { isUploading, pickAndUploadImage, removePhoto };
}
