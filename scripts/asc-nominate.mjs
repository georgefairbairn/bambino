#!/usr/bin/env node
// App Store featuring nominations (App Store Connect > Featuring Nominations), so Apple's
// editors hear about each release worth featuring. Free; see the release charter.
// Needs ASC_KEY_ID, ASC_ISSUER_ID, ASC_PRIVATE_KEY_B64 in the environment.
//   node scripts/asc-nominate.mjs list
//   node scripts/asc-nominate.mjs draft <nomination.json>   creates it unsubmitted, prints its id
//   node scripts/asc-nominate.mjs submit <id>
//   node scripts/asc-nominate.mjs delete <id>                 drafts only
// nomination.json: { "name": "<=60 chars", "type": "APP_ENHANCEMENTS" | "APP_LAUNCH" | "NEW_CONTENT",
//   "description": "<=1000 chars", "publishStartDate": "YYYY-MM-DD", "publishEndDate"?: "YYYY-MM-DD",
//   "notes"?: "<=500 chars", "supplementalMaterialsUris"?: ["https://..."], "territories"?: ["USA", "CAN"] }
// Apple asks for nominations at least three weeks before the publish date.
import { Buffer } from 'node:buffer';
import crypto from 'node:crypto';
import fs from 'node:fs';

const APP_ID = '6773164657';
const API = 'https://api.appstoreconnect.apple.com/v1';
const TERRITORIES = ['USA', 'CAN', 'GBR', 'AUS'];

function token() {
  const key = Buffer.from(process.env.ASC_PRIVATE_KEY_B64 ?? '', 'base64').toString();
  if (!key || !process.env.ASC_KEY_ID || !process.env.ASC_ISSUER_ID)
    throw new Error('ASC_* env vars missing');
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const head = b64({ alg: 'ES256', kid: process.env.ASC_KEY_ID, typ: 'JWT' });
  const body = b64({
    iss: process.env.ASC_ISSUER_ID,
    iat: now,
    exp: now + 1100,
    aud: 'appstoreconnect-v1',
  });
  const sig = crypto.sign('sha256', Buffer.from(`${head}.${body}`), {
    key: crypto.createPrivateKey(key),
    dsaEncoding: 'ieee-p1363',
  });
  return `${head}.${body}.${sig.toString('base64url')}`;
}

async function api(method, path, data) {
  const res = await fetch(API + path, {
    method,
    headers: { Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' },
    body: data ? JSON.stringify(data) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${text}`);
  return text ? JSON.parse(text) : null;
}

const [cmd, arg] = process.argv.slice(2);

if (cmd === 'list') {
  for (const state of ['DRAFT', 'SUBMITTED', 'ARCHIVED']) {
    const { data } = await api('GET', `/nominations?filter[state]=${state}&limit=50`);
    for (const n of data)
      console.log(state, n.id, n.attributes.type, n.attributes.publishStartDate, n.attributes.name);
  }
} else if (cmd === 'draft') {
  const n = JSON.parse(fs.readFileSync(arg, 'utf8'));
  if (n.name.length > 60 || n.description.length > 1000 || (n.notes ?? '').length > 500)
    throw new Error('field too long');
  const territories = n.territories ?? TERRITORIES;
  const { data } = await api('POST', '/nominations', {
    data: {
      type: 'nominations',
      attributes: {
        name: n.name,
        type: n.type,
        description: n.description,
        submitted: false,
        publishStartDate: `${n.publishStartDate}T00:00:00Z`,
        ...(n.publishEndDate && { publishEndDate: `${n.publishEndDate}T00:00:00Z` }),
        ...(n.notes && { notes: n.notes }),
        ...(n.supplementalMaterialsUris && {
          supplementalMaterialsUris: n.supplementalMaterialsUris,
        }),
        deviceFamilies: ['IPHONE'],
        locales: ['en-US', 'en-CA', 'en-GB', 'en-AU'],
        hasInAppEvents: false,
        launchInSelectMarketsFirst: false,
        preOrderEnabled: false,
      },
      relationships: {
        relatedApps: { data: [{ type: 'apps', id: APP_ID }] },
        supportedTerritories: { data: territories.map((id) => ({ type: 'territories', id })) },
      },
    },
  });
  console.log(data.id);
} else if (cmd === 'submit') {
  await api('PATCH', `/nominations/${arg}`, {
    data: { type: 'nominations', id: arg, attributes: { submitted: true } },
  });
  console.log('submitted', arg);
} else if (cmd === 'delete') {
  await api('DELETE', `/nominations/${arg}`);
  console.log('deleted', arg);
} else {
  console.error('usage: asc-nominate.mjs list | draft <file.json> | submit <id> | delete <id>');
  process.exit(1);
}
