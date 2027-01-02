#!/usr/bin/env node
// Which channel brings installs and purchases (experiment E5, issue #817).
//
//   node scripts/channel-readout.mjs codes [--from=YYYY-MM-DD] [--to=YYYY-MM-DD]
//     Offer code redemptions per code (= per outreach group), from App Store
//     daily sales reports: the "Promo Code" column names the custom code.
//     Also prints first-time downloads per day as context.
//   node scripts/channel-readout.mjs sources [--from=YYYY-MM-DD] [--to=YYYY-MM-DD]
//     First-time downloads by App Store campaign (ct=) and source type, from the
//     App Store Connect Analytics "App Downloads" report.
//   node scripts/channel-readout.mjs store [--from=YYYY-MM-DD] [--to=YYYY-MM-DD] [--country=US]
//     How often the App Store showed Bambino, and how many people tapped, opened
//     the page or downloaded, by source type, then App Store search by country.
//     The last two or three days are always low: Apple is still filling them in.
//   node scripts/channel-readout.mjs request
//     Asks Apple to start producing analytics reports (once per app). Apple only
//     allows this with an Admin-role key: set ASC_ADMIN_KEY_ID and
//     ASC_ADMIN_PRIVATE_KEY_B64 (and revoke that key afterwards).
//
// Reads use the Sales and Reports key: ASC_SALES_KEY_ID, ASC_SALES_PRIVATE_KEY_B64,
// ASC_ISSUER_ID, ASC_VENDOR_NUMBER. Campaign tokens are listed in
// website/netlify/edge-functions/app-link.js (CHANNELS) and website/build.mjs.
import crypto from 'node:crypto';
import zlib from 'node:zlib';

const APP_ID = '6773164657';
const API = 'https://api.appstoreconnect.apple.com/v1';

function token(kind = 'SALES') {
  const kid = process.env[`ASC_${kind}_KEY_ID`];
  const key = Buffer.from(process.env[`ASC_${kind}_PRIVATE_KEY_B64`] ?? '', 'base64').toString();
  if (!kid || !key || !process.env.ASC_ISSUER_ID)
    throw new Error(`ASC_${kind}_KEY_ID / ASC_${kind}_PRIVATE_KEY_B64 / ASC_ISSUER_ID missing`);
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const h = b64({ alg: 'ES256', kid, typ: 'JWT' });
  const p = b64({
    iss: process.env.ASC_ISSUER_ID,
    iat: now,
    exp: now + 900,
    aud: 'appstoreconnect-v1',
  });
  const sig = crypto
    .sign('sha256', Buffer.from(`${h}.${p}`), { key, dsaEncoding: 'ieee-p1363' })
    .toString('base64url');
  return `${h}.${p}.${sig}`;
}

async function api(url, kind = 'SALES', init = {}) {
  const r = await fetch(url.startsWith('http') ? url : API + url, {
    ...init,
    headers: { Authorization: `Bearer ${token(kind)}`, 'Content-Type': 'application/json' },
  });
  return r;
}

const args = Object.fromEntries(
  process.argv
    .slice(3)
    .map((a) => a.replace(/^--/, '').split('='))
    .map(([k, v]) => [k, v ?? true]),
);
const day = (d) => d.toISOString().slice(0, 10);
const to = args.to ?? day(new Date(Date.now() - 86400e3));
const from = args.from ?? day(new Date(Date.parse(to) - 6 * 86400e3));
function* days() {
  for (let t = Date.parse(from); t <= Date.parse(to); t += 86400e3) yield day(new Date(t));
}

// Tab-separated report (optionally gzipped) -> array of row objects.
function parseTsv(buf) {
  const text = (buf[0] === 0x1f && buf[1] === 0x8b ? zlib.gunzipSync(buf) : buf).toString();
  const [head, ...lines] = text.trim().split('\n');
  const cols = head.split('\t');
  return lines.map((l) => Object.fromEntries(l.split('\t').map((v, i) => [cols[i], v.trim()])));
}

async function codes() {
  const byCode = new Map();
  console.log(`Offer code redemptions and first downloads, ${from} to ${to}`);
  for (const d of days()) {
    const q = new URLSearchParams({
      'filter[frequency]': 'DAILY',
      'filter[reportType]': 'SALES',
      'filter[reportSubType]': 'SUMMARY',
      'filter[vendorNumber]': process.env.ASC_VENDOR_NUMBER ?? '',
      'filter[reportDate]': d,
      'filter[version]': '1_1',
    });
    const r = await api(`/salesReports?${q}`);
    // 404 = no sales that day, or the report isn't published yet (mid-day UTC).
    if (r.status === 404) {
      console.log(`${d}  no report`);
      continue;
    }
    if (!r.ok) throw new Error(`${d}: ${r.status} ${await r.text()}`);
    const rows = parseTsv(Buffer.from(await r.arrayBuffer()));
    const units = (f) => rows.filter(f).reduce((n, x) => n + Number(x.Units), 0);
    const firsts = units((x) => x['Product Type Identifier'] === '1');
    const buys = units((x) => x['Product Type Identifier'].startsWith('IA'));
    console.log(`${d}  first downloads ${firsts}, Premium purchases ${buys}`);
    for (const x of rows) {
      const code = x['Promo Code'];
      if (!code || !x['Product Type Identifier'].startsWith('IA')) continue;
      const e = byCode.get(code) ?? { units: 0, countries: new Set(), days: new Set() };
      e.units += Number(x.Units);
      e.countries.add(x['Country Code']);
      e.days.add(d);
      byCode.set(code, e);
    }
  }
  console.log('\nRedemptions by code (code = outreach group, see outreach/codes-README.md):');
  if (!byCode.size) console.log('  none');
  for (const [code, e] of [...byCode].sort((a, b) => b[1].units - a[1].units)) {
    console.log(
      `  ${code.padEnd(18)} ${e.units}  (${[...e.countries].join(', ')}; ${[...e.days].join(', ')})`,
    );
  }
}

async function reportRequests() {
  const r = await api(`/apps/${APP_ID}/analyticsReportRequests`);
  if (!r.ok) throw new Error(`analyticsReportRequests: ${r.status} ${await r.text()}`);
  // ONGOING first: its daily files win over the one-off snapshot's for the same day.
  return (await r.json()).data
    .filter((x) => !x.attributes.stoppedDueToInactivity)
    .sort((a) => (a.attributes.accessType === 'ONGOING' ? -1 : 1));
}

async function request() {
  const body = (accessType) => ({
    data: {
      type: 'analyticsReportRequests',
      attributes: { accessType },
      relationships: { app: { data: { type: 'apps', id: APP_ID } } },
    },
  });
  // ONGOING keeps daily reports coming; the snapshot backfills past history.
  for (const t of ['ONGOING', 'ONE_TIME_SNAPSHOT']) {
    const r = await api('/analyticsReportRequests', 'ADMIN', {
      method: 'POST',
      body: JSON.stringify(body(t)),
    });
    console.log(t, r.status, r.ok ? 'requested' : await r.text());
  }
}

// Rows of one report (DAILY files) from every request, keyed by the row's own
// Date, keeping one request's rows per day so the snapshot and ongoing files
// don't double count. Within a request, each daily file repeats the day before
// it, so a later file replaces the earlier one's rows for the same day.
async function reportRows(name) {
  const byDay = new Map();
  for (const req of await reportRequests()) {
    const reps = await (
      await api(`/analyticsReportRequests/${req.id}/reports?filter[name]=${name}`)
    ).json();
    const rep = reps.data?.[0];
    if (!rep) continue;
    const instances = [];
    let url = `/analyticsReports/${rep.id}/instances?filter[granularity]=DAILY&limit=200`;
    while (url) {
      const j = await (await api(url)).json();
      instances.push(...(j.data ?? []));
      url = j.links?.next;
    }
    instances.sort((a, b) =>
      a.attributes.processingDate.localeCompare(b.attributes.processingDate),
    );
    const seen = new Map();
    for (const inst of instances) {
      const file = new Map();
      const segs = await (await api(`/analyticsReportInstances/${inst.id}/segments`)).json();
      for (const s of segs.data ?? []) {
        const buf = Buffer.from(await (await fetch(s.attributes.url)).arrayBuffer());
        for (const row of parseTsv(buf)) {
          if (row['App Apple Identifier'] && row['App Apple Identifier'] !== APP_ID) continue;
          if (row.Date < from || row.Date > to || byDay.has(row.Date)) continue;
          if (!file.has(row.Date)) file.set(row.Date, []);
          file.get(row.Date).push(row);
        }
      }
      for (const [d, rows] of file) seen.set(d, rows);
    }
    for (const [d, rows] of seen) byDay.set(d, rows);
  }
  return [...byDay.values()].flat();
}

async function sources() {
  if (!(await reportRequests()).length) {
    console.log(
      'No analytics report request yet. Run `channel-readout.mjs request` once with an Admin key.',
    );
    process.exit(2);
  }
  const first = (r) => /first-time/i.test(r['Download Type'] ?? '');
  const sum = (rows, key) => {
    const m = new Map();
    for (const r of rows.filter(first)) m.set(key(r), (m.get(key(r)) ?? 0) + Number(r.Counts ?? 0));
    return [...m].sort((a, b) => b[1] - a[1]);
  };
  const standard = await reportRows('App Downloads Standard');
  const detailed = await reportRows('App Downloads Detailed');
  console.log(
    `First-time downloads, ${from} to ${to} (Apple counts only people who share analytics with developers)`,
  );
  console.log('\nBy source type (Standard report):');
  for (const [k, n] of sum(standard, (r) => r['Source Type']))
    console.log(`  ${k.padEnd(20)} ${n}`);
  console.log(
    '\nBy campaign / referring app or site (Detailed report; Apple drops rows under its privacy threshold, so these sum to less):',
  );
  const label = (r) =>
    [r['Source Type'], r.Campaign ? `ct=${r.Campaign}` : '', r['Source Info']]
      .filter(Boolean)
      .join('  ');
  for (const [k, n] of sum(detailed, label)) console.log(`  ${k.padEnd(48)} ${n}`);
}

async function store() {
  const inCountry = (r) => !args.country || r.Territory === args.country;
  const [engagement, downloads] = await Promise.all([
    reportRows('App Store Discovery and Engagement Standard'),
    reportRows('App Downloads Standard'),
  ]);
  // "Open" and "Re-download" taps come from people who already have the app.
  const column = (r) => {
    if (r['Download Type']) return /first-time/i.test(r['Download Type']) ? 'downloads' : null;
    if (r.Event === 'Impression') return 'shown';
    if (r.Event === 'Page view') return 'pageViews';
    return r.Event === 'Tap' && r['Engagement Type'] === 'Get' ? 'getTaps' : null;
  };
  const table = (title, key, keep, byDate = false) => {
    const m = new Map();
    for (const r of [...engagement, ...downloads].filter(keep)) {
      const c = column(r);
      if (!c) continue;
      const e = m.get(key(r)) ?? { shown: 0, pageViews: 0, getTaps: 0, downloads: 0 };
      e[c] += Number(r.Counts ?? 0);
      m.set(key(r), e);
    }
    const cells = (a) => a.map((v) => String(v).padStart(11)).join('');
    console.log(`\n${title.padEnd(22)}${cells(['shown', 'page views', 'Get taps', 'downloads'])}`);
    const rows = byDate
      ? [...m].sort(([a], [b]) => a.localeCompare(b))
      : [...m].sort((a, b) => b[1].shown - a[1].shown).slice(0, 12);
    for (const [k, e] of rows)
      console.log(`${k.padEnd(22)}${cells([e.shown, e.pageViews, e.getTaps, e.downloads])}`);
  };
  const isSearch = (r) => r['Source Type'] === 'App Store search';
  console.log(
    `App Store reach, ${from} to ${to}${args.country ? `, ${args.country}` : ''} (people who share analytics with developers only)`,
  );
  table('By source', (r) => r['Source Type'], inCountry);
  table(
    'Search by country',
    (r) => r.Territory,
    (r) => isSearch(r) && inCountry(r),
  );
  table(
    'Search by day',
    (r) => r.Date,
    (r) => isSearch(r) && inCountry(r),
    true,
  );
}

const cmd = process.argv[2];
if (cmd === 'codes') await codes();
else if (cmd === 'sources') await sources();
else if (cmd === 'store') await store();
else if (cmd === 'request') await request();
else {
  console.log('usage: codes | sources | store | request  [--from=YYYY-MM-DD] [--to=YYYY-MM-DD]');
  process.exit(1);
}
