// The name-ideas email from inside the Bambino app (issue #682).
//
// GET  /api/newsletter/app                    -> { subscribed }
// POST /api/newsletter/app  { subscribed, source } -> { subscribed }
//
// The app sends its Clerk sign-in token (Authorization: Bearer ...). The
// address is the verified email on their Bambino account, so there's no
// confirm step: the tap on "Yes, Send Them" (or the Settings switch) is the
// consent, recorded on the contact. Resend is the source of truth, so
// unsubscribing from an email shows as off in the app. Tokens from the
// development Clerk instance are a dry run (see newsletter/app-auth.mjs).
import { readAppToken } from '../../newsletter/app-auth.mjs';
import { resend } from '../../newsletter/resend.mjs';

// The version of the in-app wording the person saw (bump when it changes).
export const APP_WORDING = 'app-v2-2026-12'; // v2: "Name ideas in your email inbox" (#686)
const SOURCES = new Set(['app-onboarding', 'app-settings']);

export default async (req) => {
  if (req.method !== 'GET' && req.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 });
  }
  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  const who = await readAppToken(token).catch(() => null);
  if (!who) return Response.json({ error: 'auth' }, { status: 401 });

  const body = req.method === 'POST' ? await req.json().catch(() => null) : null;
  if (req.method === 'POST' && typeof body?.subscribed !== 'boolean') {
    return Response.json({ error: 'subscribed' }, { status: 400 });
  }

  if (who.mode === 'dry-run') {
    return Response.json({ subscribed: body?.subscribed ?? false, dryRun: true });
  }

  const key = process.env.RESEND_API_KEY;
  if (!key) return new Response('Not set up yet', { status: 503 });
  const api = resend(key);

  try {
    if (req.method === 'GET') {
      return Response.json({ subscribed: await api.isSubscribed(who.email) });
    }
    if (body.subscribed) {
      const now = new Date().toISOString();
      await api.subscribe(
        who.email,
        {
          consent_at: now,
          confirmed_at: now,
          consent_source: SOURCES.has(body.source) ? body.source : 'app',
          consent_wording: APP_WORDING,
        },
        await api.segmentId(),
      );
    } else {
      await api.unsubscribe(who.email);
    }
    return Response.json({ subscribed: body.subscribed });
  } catch (err) {
    console.error(err.message);
    return Response.json({ error: 'resend' }, { status: 502 });
  }
};

export const config = { path: '/api/newsletter/app' };
