#!/usr/bin/env node
/**
 * App Store release steps for .github/workflows/store-release.yml.
 *
 *   node scripts/asc-release.mjs preflight <version> <release-file>
 *   node scripts/asc-release.mjs submit <version> <release-file>
 *
 * preflight: checks the release documentation before anything is built. The
 *   release file (releases/store/<version>.md) needs a "What's new" list in
 *   brand voice. App Review notes come from docs/app-review-notes.md, which
 *   must keep its placeholders. The live version's review details must have
 *   a demo account and a contact. The new version string has to match
 *   app.config.ts and be greater than the live one.
 * submit: once the build has finished processing, creates the App Store
 *   version, attaches the build, and sets "What's New" for every locale. If
 *   releases/store/<version>-screenshots/ exists, its PNGs replace the store
 *   screenshots. It copies the review details with fresh notes, turns on the
 *   7-day phased release only if the release file says "Phased release: on",
 *   and submits for review (released automatically after approval).
 *
 * Needs ASC_KEY_ID, ASC_ISSUER_ID and ASC_PRIVATE_KEY_B64 (App Manager role).
 * Never print review details: they hold the demo account's password.
 */
import { Buffer } from 'node:buffer';
import crypto from 'node:crypto';
import fs from 'node:fs';

const APP_ID = '6773164657';
// Keep in sync with constants/links.ts. Set on every release so the listing
// can't drift back to an old host (these fields lock once a version is live).
const PRIVACY_URL = 'https://bambinobaby.xyz/privacy/';
const SUPPORT_URL = 'https://bambinobaby.xyz/support/';
const MARKETING_URL = 'https://bambinobaby.xyz/';
const BUILD_WAIT_MINUTES = 90;
const env = process.env;

function token() {
  const key = Buffer.from(env.ASC_PRIVATE_KEY_B64, 'base64').toString('utf8');
  const enc = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const head = enc({ alg: 'ES256', kid: env.ASC_KEY_ID, typ: 'JWT' });
  const body = enc({ iss: env.ASC_ISSUER_ID, iat: now, exp: now + 600, aud: 'appstoreconnect-v1' });
  const sig = crypto
    .sign('sha256', Buffer.from(`${head}.${body}`), { key, dsaEncoding: 'ieee-p1363' })
    .toString('base64url');
  return `${head}.${body}.${sig}`;
}

async function asc(path, { method = 'GET', data } = {}) {
  const res = await fetch(`https://api.appstoreconnect.apple.com${path}`, {
    method,
    headers: { Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' },
    body: data ? JSON.stringify({ data }) : undefined,
  });
  if (!res.ok) {
    // Error bodies describe the request, not the review details, so they're safe to print.
    throw new Error(`${method} ${path.split('?')[0]} failed: ${res.status} ${await res.text()}`);
  }
  return res.status === 204 ? null : res.json();
}

const rel = (type, id) => ({ data: { type, id } });

function compareVersions(a, b) {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) - (pb[i] ?? 0);
  return 0;
}

/** The text under a "## <heading>" in the release file, or '' if it has none. */
function section(file, heading) {
  const text = fs.readFileSync(file, 'utf8');
  const escaped = heading.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = text.match(
    new RegExp(`^## ${escaped}\\s*\\n([\\s\\S]*?)(?=^## |$(?![\\s\\S]))`, 'm'),
  );
  return match ? match[1].trim() : '';
}

/** "What's new" bullet list from the release file (the lines under its "## What's new" heading). */
const whatsNew = (file) => section(file, "What's new");

/**
 * Optional store listing changes in the release file, applied to every locale:
 * "## Description" (up to 4,000 characters), "## Promotional text" (170) and
 * "## Keywords" (100, comma-separated). A section left out keeps the text the
 * new version copied from the live one. "## Subtitle" (30) is set on the app
 * info instead, for every locale including the extra keyword ones. Keywords
 * and subtitle fall back to "primary" in releases/store-locales.json, the
 * standing listing every release applies ("keywordsByLocale" there gives a
 * language its own keyword field).
 */
function primaryListing() {
  try {
    return JSON.parse(fs.readFileSync('releases/store-locales.json', 'utf8')).primary ?? {};
  } catch {
    return {};
  }
}

/** The App Store name from store-locales.json, set for every locale. Its words count for search. */
const appName = () => primaryListing().name || '';

/** The subtitle: the release file's "## Subtitle", else store-locales.json's primary one. */
function subtitleFor(file) {
  return section(file, 'Subtitle') || primaryListing().subtitle || '';
}

function listing(file, locale) {
  const out = {};
  const description = section(file, 'Description');
  const promo = section(file, 'Promotional text');
  const primary = primaryListing();
  const keywords = (
    section(file, 'Keywords') ||
    primary.keywordsByLocale?.[locale] ||
    primary.keywords ||
    ''
  ).replace(/\s*,\s*/g, ',');
  if (description) out.description = description;
  if (promo) out.promotionalText = promo;
  if (keywords) out.keywords = keywords;
  return out;
}

/** What's wrong with a keyword field: too long, wasted words, or a product page word missing. */
function keywordProblems(locale, keywords, taken, required = []) {
  const problems = [];
  const words = keywords.split(',');
  if (keywords.length > LISTING_LIMITS.keywords)
    problems.push(
      `${locale} keywords are ${keywords.length} characters (limit ${LISTING_LIMITS.keywords}).`,
    );
  const wasted = words.filter((w, i) => taken.includes(w) || words.indexOf(w) !== i);
  if (wasted.length)
    problems.push(
      `${locale} keywords repeat words from the name, the subtitle or themselves: ${wasted.join(', ')}.`,
    );
  const missing = required.filter((w) => !words.includes(w));
  if (missing.length)
    problems.push(
      `${locale} keywords are missing custom product page words: ${missing.join(', ')}.`,
    );
  return problems;
}

const LISTING_LIMITS = { description: 4000, promotionalText: 170, keywords: 100 };

/**
 * Extra listing languages from releases/store-locales.json, kept only for their
 * keyword slots (the US store also searches es-MX keywords, Canada fr-CA).
 * Each copies the primary listing's text so shoppers see the same English page.
 * Failures are warnings: a missing extra locale never blocks a release.
 */
async function ensureExtraLocales(versionId, file) {
  let extra;
  try {
    extra = JSON.parse(fs.readFileSync('releases/store-locales.json', 'utf8')).extraLocales ?? {};
  } catch {
    return;
  }
  try {
    const app = (await asc(`/v1/apps/${APP_ID}`)).data;
    const primary = app.attributes.primaryLocale;
    const LIVE = ['READY_FOR_SALE', 'READY_FOR_DISTRIBUTION'];
    const infos = await asc(`/v1/apps/${APP_ID}/appInfos`);
    const info = infos.data.find(
      (i) => !LIVE.includes(i.attributes.state) && !LIVE.includes(i.attributes.appStoreState),
    );
    if (info) {
      const infoLocs = (await asc(`/v1/appInfos/${info.id}/appInfoLocalizations`)).data;
      const base = infoLocs.find((l) => l.attributes.locale === primary)?.attributes ?? {};
      for (const locale of Object.keys(extra)) {
        if (infoLocs.some((l) => l.attributes.locale === locale)) continue;
        await asc('/v1/appInfoLocalizations', {
          method: 'POST',
          data: {
            type: 'appInfoLocalizations',
            attributes: {
              locale,
              name: base.name,
              subtitle: base.subtitle,
              privacyPolicyUrl: PRIVACY_URL,
            },
            relationships: { appInfo: rel('appInfos', info.id) },
          },
        });
        console.log(`Added app info for ${locale}.`);
      }
    }
    const locs = (await asc(`/v1/appStoreVersions/${versionId}/appStoreVersionLocalizations`)).data;
    const base = locs.find((l) => l.attributes.locale === primary)?.attributes ?? {};
    for (const [locale, cfg] of Object.entries(extra)) {
      const attributes = {
        description: base.description,
        promotionalText: base.promotionalText,
        keywords: cfg.keywords,
        whatsNew: whatsNew(file),
        supportUrl: SUPPORT_URL,
        marketingUrl: MARKETING_URL,
      };
      const existing = locs.find((l) => l.attributes.locale === locale);
      if (existing) {
        await asc(`/v1/appStoreVersionLocalizations/${existing.id}`, {
          method: 'PATCH',
          data: { type: 'appStoreVersionLocalizations', id: existing.id, attributes },
        });
      } else {
        await asc('/v1/appStoreVersionLocalizations', {
          method: 'POST',
          data: {
            type: 'appStoreVersionLocalizations',
            attributes: { locale, ...attributes },
            relationships: { appStoreVersion: rel('appStoreVersions', versionId) },
          },
        });
      }
      console.log(`Set ${locale} listing (keywords: ${cfg.keywords.length} characters).`);
    }
  } catch (e) {
    console.log(`::warning::Extra listing languages not set: ${e.message}`);
  }
}

async function liveVersion() {
  const res = await asc(
    `/v1/apps/${APP_ID}/appStoreVersions?filter[platform]=IOS&filter[appStoreState]=READY_FOR_SALE&limit=1`,
  );
  return res.data[0];
}

async function preflight(version, file) {
  const problems = [];
  const configVersion = fs.readFileSync('app.config.ts', 'utf8').match(/version: '([\d.]+)'/)?.[1];
  if (configVersion !== version) {
    problems.push(`app.config.ts version is ${configVersion}, release file is for ${version}.`);
  }

  const notes = whatsNew(file);
  if (!notes) problems.push(`${file} has no "## What's new" section.`);
  if (notes.length > 4000)
    problems.push(`"What's new" is ${notes.length} characters (limit 4000).`);
  if (/—/.test(notes)) problems.push(`"What's new" uses an em-dash (brand voice says no).`);

  const subtitle = subtitleFor(file);
  if (subtitle.length > 30) problems.push(`Subtitle is ${subtitle.length} characters (limit 30).`);
  if (/[—!]/.test(subtitle))
    problems.push('Subtitle uses an em-dash or "!" (brand voice says no).');

  const name = appName();
  if (!name || name.length > 30)
    problems.push(`The App Store name "${name}" must be 1 to 30 characters.`);

  for (const [field, value] of Object.entries(listing(file))) {
    if (value.length > LISTING_LIMITS[field]) {
      problems.push(`${field} is ${value.length} characters (limit ${LISTING_LIMITS[field]}).`);
    }
    if (/—/.test(value)) problems.push(`${field} uses an em-dash (brand voice says no).`);
  }

  try {
    const extra =
      JSON.parse(fs.readFileSync('releases/store-locales.json', 'utf8')).extraLocales ?? {};
    const taken = `${name} ${subtitle}`.toLowerCase().match(/[a-z0-9]+/g);
    const pageWords = (primaryListing().productPageKeywords ?? '').split(',').filter(Boolean);
    for (const locale of ['en-US', 'en-CA', 'en-GB', 'en-AU'])
      problems.push(
        ...keywordProblems(locale, listing(file, locale).keywords ?? '', taken, pageWords),
      );
    for (const [locale, cfg] of Object.entries(extra))
      problems.push(...keywordProblems(locale, cfg.keywords ?? '', taken));
  } catch (e) {
    problems.push(`releases/store-locales.json could not be read: ${e.message}`);
  }

  const reviewNotes = fs.readFileSync('docs/app-review-notes.md', 'utf8');
  if (!reviewNotes.includes('{{WHATS_NEW}}')) {
    problems.push('docs/app-review-notes.md lost its {{WHATS_NEW}} placeholder.');
  }
  // Apple caps review notes at 4000 characters, and rejects them only at the
  // submit step, after the build (1.5.0 hit this). The demo login is filled in
  // later, so leave 150 characters for it.
  const renderedNotes = reviewNotes
    .replace(/^<!--[\s\S]*?-->\s*/, '')
    .replaceAll('{{VERSION}}', version)
    .replaceAll('{{WHATS_NEW}}', (notes ?? '').replace(/^- /gm, ''))
    .trim();
  if (renderedNotes.length > 3850) {
    problems.push(
      `App Review notes would be ${renderedNotes.length} characters plus the demo login (Apple's limit is 4000). Shorten docs/app-review-notes.md.`,
    );
  }

  const live = await liveVersion();
  const liveString = live?.attributes.versionString ?? '0.0.0';
  if (compareVersions(version, liveString) <= 0) {
    problems.push(`Version ${version} is not greater than the live ${liveString}.`);
  }
  if (live) {
    const detail = (await asc(`/v1/appStoreVersions/${live.id}/appStoreReviewDetail`)).data
      .attributes;
    if (!detail.demoAccountRequired || !detail.demoAccountName || !detail.demoAccountPassword) {
      problems.push(`The live version's review details have no demo account.`);
    }
    if (!detail.contactEmail || !detail.contactPhone) {
      problems.push(`The live version's review details have no contact email or phone.`);
    }
  }

  const pending = await asc(
    `/v1/apps/${APP_ID}/appStoreVersions?filter[platform]=IOS&filter[appStoreState]=PREPARE_FOR_SUBMISSION,WAITING_FOR_REVIEW,IN_REVIEW,PENDING_DEVELOPER_RELEASE&limit=5`,
  );
  for (const v of pending.data) {
    if (v.attributes.versionString !== version) {
      problems.push(
        `Version ${v.attributes.versionString} is already ${v.attributes.appStoreState}.`,
      );
    }
  }

  if (problems.length) {
    problems.forEach((p) => console.log(`::error::${p}`));
    process.exit(1);
  }
  console.log(`Preflight passed for ${version} (live: ${liveString}).`);
}

async function waitForBuild(version) {
  const deadline = Date.now() + BUILD_WAIT_MINUTES * 60_000;
  for (;;) {
    const res = await asc(
      `/v1/builds?filter[app]=${APP_ID}&filter[preReleaseVersion.version]=${version}&sort=-uploadedDate&limit=1`,
    );
    const build = res.data[0];
    const state = build?.attributes.processingState;
    console.log(
      `Build for ${version}: ${build ? `${build.attributes.version} ${state}` : 'not uploaded yet'}`,
    );
    if (state === 'VALID') return build;
    if (state === 'FAILED' || state === 'INVALID') throw new Error(`Build processing ${state}.`);
    if (Date.now() > deadline)
      throw new Error(`Build not processed after ${BUILD_WAIT_MINUTES} minutes.`);
    await new Promise((r) => setTimeout(r, 60_000));
  }
}

// releases/store/<version>-screenshots/*.png, if present, replace the primary
// locale's 6.7" iPhone screenshots (in file-name order). Other locales fall
// back to the primary's. Uploads go to Apple's object storage, which only the
// GitHub runner can reach, so this lives here rather than in a Claude session.
const SCREENSHOT_TYPE = 'APP_IPHONE_67';
async function uploadScreenshots(versionId, version) {
  const dir = `releases/store/${version}-screenshots`;
  if (!fs.existsSync(dir)) return;
  const files = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.png'))
    .sort();
  if (!files.length) return;
  const app = (await asc(`/v1/apps/${APP_ID}`)).data;
  const locs = await asc(`/v1/appStoreVersions/${versionId}/appStoreVersionLocalizations`);
  const loc =
    locs.data.find((l) => l.attributes.locale === app.attributes.primaryLocale) ?? locs.data[0];
  const sets = await asc(`/v1/appStoreVersionLocalizations/${loc.id}/appScreenshotSets`);
  let set = sets.data.find((s) => s.attributes.screenshotDisplayType === SCREENSHOT_TYPE);
  if (!set) {
    set = (
      await asc('/v1/appScreenshotSets', {
        method: 'POST',
        data: {
          type: 'appScreenshotSets',
          attributes: { screenshotDisplayType: SCREENSHOT_TYPE },
          relationships: {
            appStoreVersionLocalization: rel('appStoreVersionLocalizations', loc.id),
          },
        },
      })
    ).data;
  }
  const old = await asc(`/v1/appScreenshotSets/${set.id}/appScreenshots?limit=50`);
  for (const shot of old.data) await asc(`/v1/appScreenshots/${shot.id}`, { method: 'DELETE' });

  const ids = [];
  for (const name of files) {
    const bytes = fs.readFileSync(`${dir}/${name}`);
    const shot = (
      await asc('/v1/appScreenshots', {
        method: 'POST',
        data: {
          type: 'appScreenshots',
          attributes: { fileName: name, fileSize: bytes.length },
          relationships: { appScreenshotSet: rel('appScreenshotSets', set.id) },
        },
      })
    ).data;
    for (const op of shot.attributes.uploadOperations) {
      const headers = Object.fromEntries(op.requestHeaders.map((h) => [h.name, h.value]));
      const res = await fetch(op.url, {
        method: op.method,
        headers,
        body: bytes.subarray(op.offset, op.offset + op.length),
      });
      if (!res.ok) throw new Error(`Uploading ${name} failed: ${res.status} ${await res.text()}`);
    }
    await asc(`/v1/appScreenshots/${shot.id}`, {
      method: 'PATCH',
      data: {
        type: 'appScreenshots',
        id: shot.id,
        attributes: {
          uploaded: true,
          sourceFileChecksum: crypto.createHash('md5').update(bytes).digest('hex'),
        },
      },
    });
    ids.push(shot.id);
  }
  await asc(`/v1/appScreenshotSets/${set.id}/relationships/appScreenshots`, {
    method: 'PATCH',
    data: ids.map((id) => ({ type: 'appScreenshots', id })),
  });

  // Apple processes each image before the version can be submitted.
  const deadline = Date.now() + 15 * 60_000;
  for (;;) {
    const shots = await asc(`/v1/appScreenshotSets/${set.id}/appScreenshots?limit=50`);
    const states = shots.data.map((x) => x.attributes.assetDeliveryState?.state);
    if (states.some((st) => st === 'FAILED')) {
      throw new Error(
        `Apple rejected a screenshot: ${JSON.stringify(shots.data.map((x) => x.attributes.assetDeliveryState))}`,
      );
    }
    if (states.every((st) => st === 'COMPLETE')) break;
    if (Date.now() > deadline) throw new Error('Screenshots still processing after 15 minutes.');
    await new Promise((r) => setTimeout(r, 15_000));
  }
  console.log(
    `Uploaded ${files.length} screenshots (${SCREENSHOT_TYPE}, ${loc.attributes.locale}).`,
  );
}

async function submit(version, file) {
  const build = await waitForBuild(version);
  const live = await liveVersion();

  // Reuse a version left in "Prepare for submission" by an earlier failed run.
  const existing = await asc(
    `/v1/apps/${APP_ID}/appStoreVersions?filter[platform]=IOS&filter[versionString]=${version}&limit=1`,
  );
  let versionId = existing.data[0]?.id;
  if (!versionId) {
    const created = await asc('/v1/appStoreVersions', {
      method: 'POST',
      data: {
        type: 'appStoreVersions',
        attributes: { platform: 'IOS', versionString: version, releaseType: 'AFTER_APPROVAL' },
        relationships: { app: rel('apps', APP_ID) },
      },
    });
    versionId = created.data.id;
    console.log(`Created App Store version ${version}.`);
  }
  await asc(`/v1/appStoreVersions/${versionId}/relationships/build`, {
    method: 'PATCH',
    data: { type: 'builds', id: build.id },
  });
  console.log(`Attached build ${build.attributes.version}.`);

  const notes = whatsNew(file);
  const locs = await asc(`/v1/appStoreVersions/${versionId}/appStoreVersionLocalizations`);
  for (const loc of locs.data) {
    await asc(`/v1/appStoreVersionLocalizations/${loc.id}`, {
      method: 'PATCH',
      data: {
        type: 'appStoreVersionLocalizations',
        id: loc.id,
        attributes: {
          whatsNew: notes,
          supportUrl: SUPPORT_URL,
          marketingUrl: MARKETING_URL,
          ...listing(file, loc.attributes.locale),
        },
      },
    });
  }
  console.log(
    `Set "What's New", listing text and URLs for ${locs.data.map((l) => l.attributes.locale).join(', ')}.`,
  );

  await ensureExtraLocales(versionId, file);

  await uploadScreenshots(versionId, version);

  // The privacy policy URL lives on the app info, which only has an editable
  // copy while a new version is being prepared.
  const infos = await asc(`/v1/apps/${APP_ID}/appInfos`);
  // The live app info reports state READY_FOR_DISTRIBUTION (appStoreState
  // READY_FOR_SALE); only the one being prepared can be changed.
  const LIVE_INFO_STATES = ['READY_FOR_SALE', 'READY_FOR_DISTRIBUTION'];
  const editable = infos.data.find(
    (info) =>
      !LIVE_INFO_STATES.includes(info.attributes.state) &&
      !LIVE_INFO_STATES.includes(info.attributes.appStoreState),
  );
  if (editable) {
    const subtitle = subtitleFor(file);
    const infoLocs = await asc(`/v1/appInfos/${editable.id}/appInfoLocalizations`);
    for (const loc of infoLocs.data) {
      await asc(`/v1/appInfoLocalizations/${loc.id}`, {
        method: 'PATCH',
        data: {
          type: 'appInfoLocalizations',
          id: loc.id,
          attributes: { privacyPolicyUrl: PRIVACY_URL, ...(subtitle ? { subtitle } : {}) },
        },
      });
    }
    // On its own, so a name Apple refuses (taken by another app, say) leaves
    // the live name in place instead of stopping the release after the build.
    const name = appName();
    try {
      for (const loc of infoLocs.data) {
        if (!name || loc.attributes.name === name) continue;
        await asc(`/v1/appInfoLocalizations/${loc.id}`, {
          method: 'PATCH',
          data: { type: 'appInfoLocalizations', id: loc.id, attributes: { name } },
        });
        console.log(`Set the ${loc.attributes.locale} App Store name to "${name}".`);
      }
    } catch (e) {
      console.log(`::warning::App Store name not fully set to "${name}": ${e.message}`);
    }
    console.log(
      subtitle ? `Set privacy policy URL and subtitle "${subtitle}".` : 'Set privacy policy URL.',
    );
  } else {
    console.log('::warning::No editable app info, privacy policy URL left as is.');
  }

  // Review details: contact and demo account from the live version, notes from the repo.
  const prev = (await asc(`/v1/appStoreVersions/${live.id}/appStoreReviewDetail`)).data.attributes;
  const reviewNotes = fs
    .readFileSync('docs/app-review-notes.md', 'utf8')
    .replace(/^<!--[\s\S]*?-->\s*/, '')
    .replaceAll('{{VERSION}}', version)
    .replaceAll('{{WHATS_NEW}}', notes.replace(/^- /gm, ''))
    .replaceAll('{{DEMO_EMAIL}}', prev.demoAccountName)
    .replaceAll('{{DEMO_PASSWORD}}', prev.demoAccountPassword)
    .trim();
  const attributes = {
    contactFirstName: prev.contactFirstName,
    contactLastName: prev.contactLastName,
    contactPhone: prev.contactPhone,
    contactEmail: prev.contactEmail,
    demoAccountName: prev.demoAccountName,
    demoAccountPassword: prev.demoAccountPassword,
    demoAccountRequired: true,
    notes: reviewNotes,
  };
  let detailId;
  try {
    detailId = (await asc(`/v1/appStoreVersions/${versionId}/appStoreReviewDetail`)).data?.id;
  } catch {
    detailId = undefined;
  }
  if (detailId) {
    await asc(`/v1/appStoreReviewDetails/${detailId}`, {
      method: 'PATCH',
      data: { type: 'appStoreReviewDetails', id: detailId, attributes },
    });
  } else {
    await asc('/v1/appStoreReviewDetails', {
      method: 'POST',
      data: {
        type: 'appStoreReviewDetails',
        attributes,
        relationships: { appStoreVersion: rel('appStoreVersions', versionId) },
      },
    });
  }
  console.log('Set App Review details (demo account, contact, notes).');

  // Phased release is opt-in: a "Phased release: on" line in the release file
  // turns on Apple's 7-day rollout of automatic updates. George (2026-12-14):
  // go straight to 100% until Bambino has more users.
  const phasedOn = /^phased release:\s*on\b/im.test(fs.readFileSync(file, 'utf8'));
  let phased;
  try {
    phased = (await asc(`/v1/appStoreVersions/${versionId}/appStoreVersionPhasedRelease`)).data;
  } catch {
    phased = null;
  }
  if (phasedOn && !phased) {
    await asc('/v1/appStoreVersionPhasedReleases', {
      method: 'POST',
      data: {
        type: 'appStoreVersionPhasedReleases',
        attributes: { phasedReleaseState: 'INACTIVE' },
        relationships: { appStoreVersion: rel('appStoreVersions', versionId) },
      },
    });
  } else if (!phasedOn && phased) {
    await asc(`/v1/appStoreVersionPhasedReleases/${phased.id}`, { method: 'DELETE' });
  }
  console.log(phasedOn ? 'Phased release on (7 days).' : 'No phased release: 100% on approval.');

  const submission = await asc('/v1/reviewSubmissions', {
    method: 'POST',
    data: {
      type: 'reviewSubmissions',
      attributes: { platform: 'IOS' },
      relationships: { app: rel('apps', APP_ID) },
    },
  });
  await asc('/v1/reviewSubmissionItems', {
    method: 'POST',
    data: {
      type: 'reviewSubmissionItems',
      relationships: {
        reviewSubmission: rel('reviewSubmissions', submission.data.id),
        appStoreVersion: rel('appStoreVersions', versionId),
      },
    },
  });
  await asc(`/v1/reviewSubmissions/${submission.data.id}`, {
    method: 'PATCH',
    data: { type: 'reviewSubmissions', id: submission.data.id, attributes: { submitted: true } },
  });
  console.log(
    `Submitted ${version} for review. After approval it goes ${phasedOn ? 'out in phases over 7 days' : 'to everyone at once'}.`,
  );
}

const [cmd, version, file] = process.argv.slice(2);
if (!/^\d+\.\d+\.\d+$/.test(version ?? '') || !file) {
  console.error('Usage: asc-release.mjs preflight|submit <x.y.z> <release-file>');
  process.exit(2);
}
try {
  if (cmd === 'preflight') await preflight(version, file);
  else if (cmd === 'submit') await submit(version, file);
  else throw new Error(`Unknown command ${cmd}`);
} catch (err) {
  console.error(`::error::${err.message}`);
  process.exit(1);
}
