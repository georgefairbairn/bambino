/**
 * Report backend errors to Sentry (#411).
 *
 * Convex only forwards exceptions to Sentry on its paid Pro plan, so actions
 * report their own errors over Sentry's HTTP envelope API. Queries and
 * mutations can't make network calls (and roll back on throw); their errors
 * reach Sentry from the app, tagged `source:convex` there.
 *
 * Set `SENTRY_DSN` on the production deployment only. Without it this is a
 * no-op, so dev, tests and preview deployments send nothing. Events go to
 * environment `convex` so the release watchdog, which watches app releases in
 * `production`, keeps them apart.
 */

type ParsedDsn = { url: string; dsn: string };

export function parseDsn(dsn: string | undefined): ParsedDsn | null {
  if (!dsn) return null;
  const match = /^(https?):\/\/([^@/]+)@([^/]+)\/(?:.*\/)?(\d+)$/.exec(dsn.trim());
  if (!match) return null;
  const [, protocol, publicKey, host, projectId] = match;
  return {
    dsn: dsn.trim(),
    url: `${protocol}://${host}/api/${projectId}/envelope/?sentry_key=${publicKey}&sentry_version=7`,
  };
}

function randomEventId(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function buildEnvelope(
  dsn: string,
  error: unknown,
  fn: string,
  extra: Record<string, unknown> = {},
  now: Date = new Date(),
): string {
  const err = error instanceof Error ? error : new Error(String(error));
  const eventId = randomEventId();
  const event = {
    event_id: eventId,
    timestamp: now.getTime() / 1000,
    platform: 'javascript',
    level: 'error',
    logger: 'convex',
    server_name: 'convex',
    environment: process.env.SENTRY_ENVIRONMENT ?? 'convex',
    transaction: fn,
    tags: { source: 'convex', 'convex.function': fn },
    exception: {
      values: [
        {
          type: err.name || 'Error',
          value: err.message,
          ...(err.stack ? { stacktrace: { frames: stackFrames(err.stack) } } : {}),
        },
      ],
    },
    extra,
  };
  return [
    JSON.stringify({ event_id: eventId, dsn, sent_at: now.toISOString() }),
    JSON.stringify({ type: 'event' }),
    JSON.stringify(event),
  ].join('\n');
}

/** Sentry wants frames oldest-first; keep the raw line as the function name. */
function stackFrames(stack: string): { function: string; filename?: string }[] {
  return stack
    .split('\n')
    .slice(1)
    .map((line) => line.trim().replace(/^at\s+/, ''))
    .filter(Boolean)
    .slice(0, 30)
    .reverse()
    .map((line) => {
      const file = /\(?([^\s()]+:\d+:\d+)\)?$/.exec(line)?.[1];
      return file ? { function: line, filename: file } : { function: line };
    });
}

/**
 * Send one error to Sentry. Never throws: reporting must not mask the
 * original error or break the action that called it.
 */
export async function reportError(
  error: unknown,
  fn: string,
  extra: Record<string, unknown> = {},
): Promise<void> {
  const parsed = parseDsn(process.env.SENTRY_DSN);
  if (!parsed) return;
  try {
    await fetch(parsed.url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-sentry-envelope' },
      body: buildEnvelope(parsed.dsn, error, fn, extra),
    });
  } catch {
    // Sentry unreachable: nothing more we can do from here.
  }
}
