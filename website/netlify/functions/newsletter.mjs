// Signup and confirm for the weekly name-ideas email (issue #612).
//
// POST /api/newsletter/subscribe  email, source  -> emails a confirm link
// POST /api/newsletter/confirm    t (token)      -> adds them to Resend
//
// Double opt-in: nobody is added until they tap the link we email them, and
// the token in that link carries their consent record (see newsletter/token.mjs).
// Needs RESEND_API_KEY, NEWSLETTER_SECRET and NEWSLETTER_POSTAL_ADDRESS in the
// Netlify environment.
import { confirmEmail } from '../../newsletter/emails.mjs';
import { FROM, REPLY_TO, resend } from '../../newsletter/resend.mjs';
import { WORDING } from '../../newsletter/site.mjs';
import { makeToken, readToken, validEmail } from '../../newsletter/token.mjs';

const SITE = 'https://bambinobaby.xyz';

const redirect = (path) => new Response(null, { status: 303, headers: { Location: path } });

function reply(req, status, body, fallbackPath) {
  if ((req.headers.get('accept') ?? '').includes('application/json')) {
    return Response.json(body, { status });
  }
  return redirect(fallbackPath);
}

export default async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  const { RESEND_API_KEY: key, NEWSLETTER_SECRET: secret } = process.env;
  const address = process.env.NEWSLETTER_POSTAL_ADDRESS;
  if (!key || !secret || !address) return new Response('Not set up yet', { status: 503 });

  const form = new URLSearchParams(await req.text());
  const api = resend(key);
  const action = new URL(req.url).pathname.split('/').pop();

  if (action === 'subscribe') {
    // Bots fill the hidden field; pretend it worked.
    if (form.get('company')) return reply(req, 200, { ok: true }, '/newsletter/check-email/');
    const email = (form.get('email') ?? '').trim().toLowerCase();
    if (!validEmail(email)) return reply(req, 400, { error: 'email' }, '/newsletter/expired/');
    const source = (form.get('source') ?? 'unknown').slice(0, 80);
    const token = makeToken(secret, { email, source, wording: WORDING });
    try {
      await api.sendEmail({
        from: FROM,
        reply_to: REPLY_TO,
        to: [email],
        ...confirmEmail({ link: `${SITE}/newsletter/confirm/?t=${token}`, address }),
      });
    } catch (err) {
      console.error(err.message);
      return reply(req, 502, { error: 'send' }, '/newsletter/expired/');
    }
    return reply(req, 200, { ok: true }, '/newsletter/check-email/');
  }

  if (action === 'confirm') {
    const t = readToken(secret, form.get('t'));
    if (!t) return redirect('/newsletter/expired/');
    try {
      await api.subscribe(
        t.email,
        {
          consent_at: new Date(t.at).toISOString(),
          confirmed_at: new Date().toISOString(),
          consent_source: t.source,
          consent_wording: t.wording,
        },
        await api.segmentId(),
      );
    } catch (err) {
      console.error(err.message);
      return new Response('Something went wrong. Please try the link again in a minute.', {
        status: 502,
      });
    }
    return redirect('/newsletter/confirmed/');
  }

  return new Response('Not found', { status: 404 });
};

export const config = { path: ['/api/newsletter/subscribe', '/api/newsletter/confirm'] };
