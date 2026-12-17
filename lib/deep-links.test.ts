import { describe, expect, test } from 'vitest';
import { isSsoCallback } from './deep-links';

describe('isSsoCallback', () => {
  test('matches the Google sign-in callback however it arrives', () => {
    expect(isSsoCallback('bambino://sso-callback?rotating_token_nonce=abc')).toBe(true);
    expect(isSsoCallback('bambino:///sso-callback')).toBe(true);
    expect(isSsoCallback('/sso-callback')).toBe(true);
    expect(isSsoCallback('sso-callback')).toBe(true);
    expect(isSsoCallback('exp://192.168.1.2:8081/--/sso-callback?x=1')).toBe(true);
  });

  test('leaves other links alone', () => {
    expect(isSsoCallback('/(tabs)/explore')).toBe(false);
    expect(isSsoCallback('bambino://join?code=HK7M2QRT')).toBe(false);
    expect(isSsoCallback('/sso-callbackx')).toBe(false);
    expect(isSsoCallback('/')).toBe(false);
  });
});
