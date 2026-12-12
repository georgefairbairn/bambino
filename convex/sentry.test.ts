import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildEnvelope, parseDsn, reportError } from './sentry';

const DSN = 'https://abc123@o42.ingest.us.sentry.io/4507';

describe('parseDsn', () => {
  it('builds the envelope URL from a DSN', () => {
    expect(parseDsn(DSN)).toEqual({
      dsn: DSN,
      url: 'https://o42.ingest.us.sentry.io/api/4507/envelope/?sentry_key=abc123&sentry_version=7',
    });
  });

  it('returns null for a missing or malformed DSN', () => {
    expect(parseDsn(undefined)).toBeNull();
    expect(parseDsn('not a dsn')).toBeNull();
  });
});

describe('buildEnvelope', () => {
  it('tags the event as a Convex error in its own environment', () => {
    const [header, item, body] = buildEnvelope(DSN, new Error('boom'), 'revenuecat:webhook', {
      eventType: 'INITIAL_PURCHASE',
    }).split('\n');
    const event = JSON.parse(body ?? '');
    expect(JSON.parse(header ?? '').dsn).toBe(DSN);
    expect(JSON.parse(item ?? '')).toEqual({ type: 'event' });
    expect(event.environment).toBe('convex');
    expect(event.tags).toEqual({ source: 'convex', 'convex.function': 'revenuecat:webhook' });
    expect(event.exception.values[0]).toMatchObject({ type: 'Error', value: 'boom' });
    expect(event.extra).toEqual({ eventType: 'INITIAL_PURCHASE' });
    expect(event.event_id).toMatch(/^[0-9a-f]{32}$/);
  });
});

describe('reportError', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('does nothing without SENTRY_DSN', async () => {
    vi.stubEnv('SENTRY_DSN', '');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await reportError(new Error('boom'), 'x:y');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('posts to Sentry and never throws when Sentry is down', async () => {
    vi.stubEnv('SENTRY_DSN', DSN);
    const fetchMock = vi.fn().mockRejectedValue(new Error('offline'));
    vi.stubGlobal('fetch', fetchMock);
    await expect(reportError(new Error('boom'), 'x:y')).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/api/4507/envelope/'),
      expect.objectContaining({ method: 'POST' }),
    );
  });
});
