import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { PostHogMock, updates } = vi.hoisted(() => ({
  PostHogMock: vi.fn(),
  updates: { updateId: null as string | null, isEmbeddedLaunch: true },
}));

vi.mock('posthog-react-native', () => ({ default: PostHogMock }));
vi.mock('expo-updates', () => updates);

async function appPropertiesSent() {
  const { initAnalytics } = await import('./analytics');
  await initAnalytics();
  const options = PostHogMock.mock.calls[0]?.[1];
  return options.customAppProperties({ $app_version: '1.6.1' });
}

describe('initAnalytics', () => {
  beforeEach(() => {
    vi.resetModules();
    PostHogMock.mockReset();
    vi.stubEnv('EXPO_PUBLIC_POSTHOG_API_KEY', 'phc_test');
    vi.stubGlobal('__DEV__', false);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('puts the running OTA update on every event', async () => {
    updates.updateId = 'update-123';
    updates.isEmbeddedLaunch = false;
    expect(await appPropertiesSent()).toEqual({
      $app_version: '1.6.1',
      ota_update: 'update-123',
    });
  });

  it('says embedded when the app runs the code inside the store build', async () => {
    // The code inside a store build has an update id of its own.
    updates.updateId = 'embedded-uuid';
    updates.isEmbeddedLaunch = true;
    expect(await appPropertiesSent()).toEqual({
      $app_version: '1.6.1',
      ota_update: 'embedded',
    });
  });
});

describe('isFlagOn', () => {
  it('is off before PostHog has started, or when the flag is unknown', async () => {
    vi.resetModules();
    vi.stubEnv('EXPO_PUBLIC_POSTHOG_API_KEY', 'phc_test');
    vi.stubGlobal('__DEV__', false);
    const { initAnalytics, isFlagOn } = await import('./analytics');
    expect(isFlagOn('some-flag')).toBe(false);

    const isFeatureEnabled = vi.fn((flag: string) => (flag === 'on-flag' ? true : undefined));
    PostHogMock.mockImplementation(function () {
      return { isFeatureEnabled };
    });
    await initAnalytics();
    expect(isFlagOn('some-flag')).toBe(false);
    expect(isFlagOn('on-flag')).toBe(true);
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });
});
