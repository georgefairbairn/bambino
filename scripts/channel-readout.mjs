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

async function reportRequest() {
  const r = await api(`/apps/${APP_ID}/analyticsReportRequests`);
  if (!r.ok) throw new Error(`analyticsReportRequests: ${r.status} ${await r.text()}`);
  return (await r.json()).data.find(
    (x) => x.attributes.accessType === 'ONGOING' && !x.attributes.stoppedDueToInactivity,
  );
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

async function sources() {
  const req = await reportRequest();
  if (!req) {
    console.log(
      'No analytics report request yet. Run `channel-readout.mjs request` once with an Admin key.',
    );
    process.exit(2);
  }
  const reps = await api(
    `/analyticsReportRequests/${req.id}/reports?filter[name]=App Downloads Standard`,
  );
  const rep = (await reps.json()).data?.[0];
  if (!rep) {
    console.log('Apple has not produced the App Downloads report yet (takes 1 to 2 days).');
    return;
  }
  const totals = new Map();
  let url = `/analyticsReports/${rep.id}/instances?filter[granularity]=DAILY&limit=200`;
  while (url) {
    const j = await (await api(url)).json();
    for (const inst of j.data ?? []) {
      const d = inst.attributes.processingDate;
      if (d < from || d > to) continue;
      const segs = await (await api(`/analyticsReportInstances/${inst.id}/segments`)).json();
      for (const s of segs.data ?? []) {
        const buf = Buffer.from(await (await fetch(s.attributes.url)).arrayBuffer());
        for (const row of parseTsv(buf)) {
          if (row['App Apple Identifier'] && row['App Apple Identifier'] !== APP_ID) continue;
          if (!/first-time/i.test(row['Download Type'] ?? '')) continue;
          const campaign = row.Campaign && row.Campaign !== 'None' ? row.Campaign : '(no campaign)';
          const k = `${campaign}\t${row['Source Type'] ?? ''}`;
          totals.set(k, (totals.get(k) ?? 0) + Number(row.Counts ?? 0));
        }
      }
    }
    url = j.links?.next;
  }
  console.log(`First-time downloads by campaign and source, ${from} to ${to}`);
  console.log(
    '(Apple counts only people who share analytics with developers, and hides small numbers.)',
  );
  for (const [k, n] of [...totals].sort((a, b) => b[1] - a[1])) {
    const [c, s] = k.split('\t');
    console.log(`  ${c.padEnd(16)} ${s.padEnd(18)} ${n}`);
  }
}

const cmd = process.argv[2];
if (cmd === 'codes') await codes();
else if (cmd === 'sources') await sources();
else if (cmd === 'request') await request();
else {
  console.log('usage: codes | sources | request  [--from=YYYY-MM-DD] [--to=YYYY-MM-DD]');
  process.exit(1);
}
