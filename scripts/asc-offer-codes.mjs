#!/usr/bin/env node
// Per-group custom codes on the App Store half-price Premium offer (community outreach).
// Needs ASC_KEY_ID, ASC_ISSUER_ID, ASC_PRIVATE_KEY_B64 in the environment.
//   node scripts/asc-offer-codes.mjs list            (prints each code's one-tap redeem link)
//   node scripts/asc-offer-codes.mjs create CODE [CODE...]
//   node scripts/asc-offer-codes.mjs deactivate CODE [CODE...]
// Apple's minimum (and our limit) is 500 redemptions per code. Codes can take 2-3 days to start working.
import crypto from 'node:crypto';

const OFFER = '028d19ae-73d6-47bf-9ccb-ba78d18c8bd3'; // Premium, half price, never purchased
const API = 'https://api.appstoreconnect.apple.com/v1';
const APP_ID = '6773164657'; // Bambino's Apple app id
// One-tap redemption: opens the App Store with the code filled in (installs the app if needed).
const redeemLink = (code) => `https://apps.apple.com/redeem?ctx=offercodes&id=${APP_ID}&code=${encodeURIComponent(code)}`;

function token() {
  const key = Buffer.from(process.env.ASC_PRIVATE_KEY_B64 ?? '', 'base64').toString();
  if (!key || !process.env.ASC_KEY_ID || !process.env.ASC_ISSUER_ID) throw new Error('ASC_* env vars missing');
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const h = b64({ alg: 'ES256', kid: process.env.ASC_KEY_ID, typ: 'JWT' });
  const p = b64({ iss: process.env.ASC_ISSUER_ID, iat: now, exp: now + 900, aud: 'appstoreconnect-v1' });
  const sig = crypto.sign('sha256', Buffer.from(`${h}.${p}`), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url');
  return `${h}.${p}.${sig}`;
}
const H = { Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' };

async function list() {
  const out = [];
  let url = `${API}/inAppPurchaseOfferCodes/${OFFER}/customCodes?limit=200`;
  while (url) {
    const r = await fetch(url, { headers: H });
    const j = await r.json();
    if (!r.ok) throw new Error(`${r.status} ${JSON.stringify(j.errors)}`);
    out.push(...j.data);
    url = j.links?.next;
  }
  return out;
}

const [cmd, ...codes] = process.argv.slice(2);
if (cmd === 'list') {
  for (const c of await list()) console.log(c.attributes.customCode, c.attributes.active ? 'active' : 'off', c.id, redeemLink(c.attributes.customCode));
} else if (cmd === 'create') {
  const existing = new Set((await list()).map((c) => c.attributes.customCode));
  for (const raw of codes) {
    const code = raw.toUpperCase();
    if (!/^[A-Z0-9]{4,30}$/.test(code)) { console.log(code, 'skipped: letters and digits only'); continue; }
    if (existing.has(code)) { console.log(code, 'already exists'); continue; }
    const body = { data: { type: 'inAppPurchaseOfferCodeCustomCodes', attributes: { customCode: code, numberOfCodes: 500 },
      relationships: { offerCode: { data: { type: 'inAppPurchaseOfferCodes', id: OFFER } } } } };
    const r = await fetch(`${API}/inAppPurchaseOfferCodeCustomCodes`, { method: 'POST', headers: H, body: JSON.stringify(body) });
    const j = await r.json();
    console.log(code, r.status, r.ok ? `created ${redeemLink(code)}` : JSON.stringify(j.errors));
  }
} else if (cmd === 'deactivate') {
  const byCode = new Map((await list()).map((c) => [c.attributes.customCode, c.id]));
  for (const raw of codes) {
    const id = byCode.get(raw.toUpperCase());
    if (!id) { console.log(raw, 'not found'); continue; }
    const body = { data: { type: 'inAppPurchaseOfferCodeCustomCodes', id, attributes: { active: false } } };
    const r = await fetch(`${API}/inAppPurchaseOfferCodeCustomCodes/${id}`, { method: 'PATCH', headers: H, body: JSON.stringify(body) });
    console.log(raw, r.status, r.ok ? 'switched off' : JSON.stringify((await r.json()).errors));
  }
} else {
  console.log('usage: list | create CODE... | deactivate CODE...');
  process.exit(1);
}
