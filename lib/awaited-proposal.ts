import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Sentry from '@sentry/react-native';

const KEY = 'bambino_awaited_proposal';

/** Remember the match I proposed and am waiting on. */
export async function rememberAwaitedProposal(matchId: string): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY, matchId);
  } catch (error) {
    Sentry.captureException(error);
  }
}

/** True once for the awaited match, then it's forgotten. */
export async function takeAwaitedProposal(matchId: string): Promise<boolean> {
  try {
    if ((await AsyncStorage.getItem(KEY)) !== matchId) return false;
    await AsyncStorage.removeItem(KEY);
    return true;
  } catch (error) {
    Sentry.captureException(error);
    return false;
  }
}
