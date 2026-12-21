// bambinobaby.xyz/app and the per-channel short links (/tiktok, /ig, /fb...):
// every link we post outside the website goes through here, so the App Store
// campaign token (ct=) says which channel brought the install (App Store
// Connect > Analytics > Sources > Campaigns). The website's own badges carry
// ct=website (build.mjs) and go straight to the App Store.
//
// Plain /app is the share kit (QR code, printed flyers, ready-made posts) and,
// until the app update that moves them to /invite reaches everyone, old
// partner invites. /app?c=<channel> picks any channel in CHANNELS.
//
// Android phones go to the Android waitlist page (/android/) until Bambino is
// on Google Play; everyone else goes to the App Store. Once the Play listing is
// live, point Android at it here (issue #623).
//
// Each redirect is also counted in PostHog (app_link_redirect, channel and
// platform only, no person profile), so clicks per channel show up the same
// day, before Apple's numbers do.

const APP_STORE = (ct) =>
  `https://apps.apple.com/app/apple-store/id6773164657?pt=128900222&ct=${ct}&mt=8`;

// Campaign tokens (Apple allows up to 40 characters). Keep in step with
// scripts/channel-readout.mjs and the social/outreach skills.
export const CHANNELS = {
  'share-kit': 'share-kit', // plain /app: bambinobaby.xyz/share QR code, flyer, posts
  invite: 'invite', // partner invite text (constants/links.ts), via /invite
  outreach: 'outreach', // community outreach and partner pitch emails
  press: 'press', // press pitches
  newsletter: 'newsletter', // the weekly name-ideas email
  tiktok: 'tiktok', // TikTok bio link
  instagram: 'instagram', // Instagram bio link
  facebook: 'facebook', // Facebook post captions
  youtube: 'youtube', // YouTube channel and Shorts descriptions
  pinterest: 'pinterest', // Pinterest app pin
  reddit: 'reddit',
};

// Short paths for bios and captions: bambinobaby.xyz/tiktok etc.
const PATHS = {
  '/app': null,
  '/invite': 'invite',
  '/tiktok': 'tiktok',
  '/ig': 'instagram',
  '/fb': 'facebook',
  '/yt': 'youtube',
};

export function channelFor(url) {
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const fromPath = PATHS[path];
  if (fromPath) return fromPath;
  const c = (url.searchParams.get('c') ?? '').toLowerCase();
  return Object.hasOwn(CHANNELS, c) ? CHANNELS[c] : 'share-kit';
}

const POSTHOG_KEY = 'phc_mvAvsgtKk252RCDUX3frrCzVDmETGN4xDTsCJovmedAj';

function count(channel, platform, request) {
  let referrer = '$direct';
  try {
    referrer = new URL(request.headers.get('referer') ?? '').host || '$direct';
  } catch {}
  return fetch('https://us.i.posthog.com/i/v0/e/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      api_key: POSTHOG_KEY,
      event: 'app_link_redirect',
      distinct_id: `web-${crypto.randomUUID()}`,
      properties: {
        $process_person_profile: false,
        $geoip_disable: true,
        $lib: 'bambino-edge',
        channel,
        platform,
        referrer_host: referrer,
      },
    }),
  }).catch(() => {});
}

export default async (request) => {
  const url = new URL(request.url);
  const channel = channelFor(url);
  const ua = request.headers.get('user-agent') ?? '';
  const platform = /android/i.test(ua) ? 'android' : /iphone|ipad|ipod/i.test(ua) ? 'ios' : 'other';
  // Link-preview bots (iMessage, Facebook, Slack) fetch the link too; skip them.
  // Waits for PostHog (at most 1.5s) before redirecting: in testing on a deploy
  // preview, about half the counts sent through context.waitUntil were lost.
  if (!/bot|crawl|spider|facebookexternalhit|preview|slack|whatsapp|telegram/i.test(ua)) {
    await Promise.race([
      count(channel, platform, request),
      new Promise((r) => setTimeout(r, 1500)),
    ]);
  }
  const target = platform === 'android' ? '/android/' : APP_STORE(channel);
  return new Response(null, {
    status: 302,
    headers: { Location: target, 'Cache-Control': 'no-store', Vary: 'User-Agent' },
  });
};

export const config = { path: ['/app', '/invite', '/tiktok', '/ig', '/fb', '/yt'] };
