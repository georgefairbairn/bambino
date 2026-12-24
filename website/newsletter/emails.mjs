/**
 * The emails: the confirm-your-email message and each Friday's issue.
 *
 * Each issue takes one of the website's name lists (website/data/names.json)
 * as its theme and shows five of its names, with a fact from the swipe study
 * (website/data/swipe-study.json). Which list and which five follow from the
 * issue number alone, so the weekly send needs no saved state: it cycles
 * through THEMES, then starts again with the next five names of each list.
 *
 * Every email carries what Canada's anti-spam law (CASL) asks for: who it's
 * from, a postal address, and an unsubscribe link that works in one tap.
 */
// Imported (not read from disk) so the Netlify function bundle carries them.
import NAMES_DATA from '../data/names.json' with { type: 'json' };
import STUDY_DATA from '../data/swipe-study.json' with { type: 'json' };

const SITE = 'https://bambinobaby.xyz';
// ct=newsletter on the App Store (netlify/edge-functions/app-link.js).
const APP_LINK = `${SITE}/app?c=newsletter`;
const INTRO =
  'Bambino helps couples choose a baby name together. Swipe through baby names and find matches with your partner.';

// The Friday of issue 0. Issue n goes out n weeks later.
export const FIRST_ISSUE = Date.UTC(2026, 11, 18);
export const issueNumber = (now = Date.now()) =>
  Math.max(0, Math.floor((now - FIRST_ISSUE + 3 * 86400000) / (7 * 86400000)));

// Website lists used as themes, in order. Leaves out the Arabic-origin lists
// and the plain top-100 lists. Add new lists at the END so past issues keep
// their numbers.
export const THEMES = [
  'baby-names-2027',
  'vintage-girl-names',
  'names-that-mean-light',
  'short-boy-names',
  'rising-girl-names-uk',
  'nature-names-trees-meadows',
  'vintage-boy-names',
  'names-that-mean-strong',
  'gender-neutral-names',
  'french-girl-names',
  'names-that-mean-star-moon-sky',
  'rising-boy-names-us',
  'greek-girl-names',
  'short-girl-names',
  'names-that-mean-king-queen-noble',
  'rising-girl-names-us',
  'english-boy-names',
  'names-that-mean-flower',
  'rising-boy-names-uk',
  'latin-girl-names',
  'hebrew-boy-names',
  'english-girl-names',
  'spanish-boy-names',
  'hebrew-girl-names',
  'latin-boy-names',
];

// George (2026-12-13/14): no Arabic names in marketing, never Wren, and
// Vicente read as random.
const SKIP_NAMES = new Set(['Vicente']);
// Spelling variants (Ailany, Eithan, Oaklynn) read as random in a short
// list of ideas, so issues stick to the main forms.
const VARIANT = /variant spelling|creative variation|spelling of|alternative spelling|variant of/i;
const skip = (n) =>
  !n ||
  n.origin === 'Arabic' ||
  SKIP_NAMES.has(n.name) ||
  n.name.startsWith('Wren') ||
  VARIANT.test(n.meaning ?? '') ||
  !familiar(n);

// In the top 300 somewhere in the latest year, so issues aren't full of rare
// names that read as random (Jasai, Kaizen).
function familiar(n) {
  const { latest } = data().names;
  return ['us', 'uk', 'au'].some((c) => {
    const r = rankAt(n, c, latest[c]);
    return r != null && r <= 300;
  });
}

const fmt = (n) => n.toLocaleString('en-US');

const GENDER = { F: 'Girl', M: 'Boy', N: 'Boy or girl' };
const PLACE = { us: 'US', uk: 'UK', au: 'Australia' };

const esc = (s) =>
  String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

let cache;
function data() {
  cache ??= {
    names: NAMES_DATA,
    study: STUDY_DATA,
  };
  return cache;
}

/** The first one or two sentences of a meaning, kept under ~220 characters. */
export function shortMeaning(text) {
  const sentences = text.match(/[^.!?]+[.!?]+['’")]*(\s|$)/g) ?? [text];
  let out = sentences[0].trim();
  if (sentences[1] && out.length + sentences[1].length <= 220) out += ` ${sentences[1].trim()}`;
  return out;
}

function rankAt(n, c, year) {
  const s = n[c];
  if (!s) return null;
  return s.rank[year - s.start] ?? null;
}

/** "US #30 (up from #366 in 2020) · UK #217 · Australia #47" */
export function ranksLine(n, { latest, rankLimit }) {
  const parts = [];
  for (const c of ['us', 'uk', 'au']) {
    const r = rankAt(n, c, latest[c]);
    if (r == null || r > rankLimit[c]) continue;
    let part = `${PLACE[c]} #${fmt(r)}`;
    if (c === 'us') {
      const before = rankAt(n, 'us', latest.us - 5);
      if (before && before > r * 1.5 && before - r >= 20) {
        part += ` (up from #${fmt(before)} in ${latest.us - 5})`;
      }
    }
    parts.push(part);
  }
  return parts.length ? `${parts.join(' · ')} in ${latest.us}` : '';
}

/** [country, rank] of the name's best current rank, as the website lists show it. */
function bestRank(n, { latest, rankLimit }) {
  let best = null;
  for (const c of ['us', 'uk', 'au']) {
    const r = rankAt(n, c, latest[c]);
    if (r != null && r <= rankLimit[c] && (!best || r < best[1])) best = [c, r];
  }
  return best;
}

// A name shown in the last RECENT issues isn't repeated.
const RECENT = 12;

/**
 * Five names for issue n, from its theme list. Works through issues 0..n in
 * order so it can skip names used recently; the result depends only on n and
 * the data.
 */
export function pickIssue(n) {
  const { names } = data();
  const bySlug = Object.fromEntries(names.lists.map((l) => [l.slug, l]));
  const themes = THEMES.filter((s) => bySlug[s]);
  const lastShown = new Map();
  let result;
  for (let k = 0; k <= n; k++) {
    const list = bySlug[themes[k % themes.length]];
    const round = Math.floor(k / themes.length);
    const rows = list.rows.map((r) => r.slug).filter((s) => !skip(names.names[s]));
    const picked = [];
    const fresh = (s) => !(k - (lastShown.get(s) ?? -Infinity) <= RECENT);
    const unlike = (s) => picked.every((p) => p.slice(0, 3) !== s.slice(0, 3));
    // First pass: fresh names only; second pass allows repeats if the list is short.
    for (const ok of [(s) => fresh(s) && unlike(s), unlike]) {
      for (let i = 0; i < rows.length && picked.length < 5; i++) {
        const s = rows[(round * 5 + i) % rows.length];
        if (!picked.includes(s) && ok(s)) picked.push(s);
      }
    }
    for (const s of picked) lastShown.set(s, k);
    result = { list, slugs: picked };
  }
  return result;
}

function couplesFact(n) {
  const { study, names } = data();
  const known = Object.fromEntries(Object.values(names.names).map((x) => [x.name, x]));
  const three = (rows) => {
    const out = [];
    for (const r of rows) {
      if (skip(known[r.name] ?? { name: r.name })) continue;
      if (out.some((o) => o.slice(0, 5) === r.name.slice(0, 5))) continue;
      out.push(r.name);
      if (out.length === 3) break;
    }
    return `${out[0]}, ${out[1]} and ${out[2]}`;
  };
  const swipes = `${Math.round(study.totals.swipesRounded / 1000)},000`;
  const facts = [
    `Across about ${swipes} swipes in Bambino, the names partners most often both liked were ${three(study.agree)}.`,
    `The girl names Bambino users like most often: ${three(study.girls)}.`,
    `The boy names Bambino users like most often: ${three(study.boys)}.`,
    `The names that split couples most often: ${three(study.divisive)}. One partner liked them and the other passed.`,
    `Well liked by Bambino users, but still outside the US top 300: ${three(study.underrated)}.`,
  ];
  return facts[n % facts.length];
}

// Website look (website/src/styles.css): mint page, ink text, Gabarito
// headings. Mail apps that load web fonts (Apple Mail, iOS) get Gabarito; the
// rest fall back to a bold system font. The logo and App Store badge are
// images, since Alfa Slab One can't be relied on in email.
const INK = '#2d1b4e';
const INK_SOFT = '#6b5b7b';
const MINT_DEEP = '#059669';
const BG = '#f7fdf9';
const BORDER = '#d9f2e4';
const TITLE_FONT = "Gabarito,'Helvetica Neue',Helvetica,Arial,sans-serif";
const SANS =
  "system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

function footerHtml(address, { unsubscribe = true } = {}) {
  return `<tr><td style="padding:28px 4px 8px;border-top:1px solid ${BORDER};font-family:${SANS};font-size:12px;line-height:1.6;color:${INK_SOFT};text-align:center">
${
  unsubscribe
    ? `You’re getting this because you signed up for name ideas at bambinobaby.xyz.<br>
<a href="{{{RESEND_UNSUBSCRIBE_URL}}}" style="color:${INK_SOFT}">Unsubscribe</a> in one tap, any time.<br>`
    : ''
}
Bambino · ${esc(address)} · <a href="mailto:hello@bambinobaby.xyz" style="color:${INK_SOFT}">hello@bambinobaby.xyz</a>
</td></tr>`;
}

function shell({ preheader, body, footer }) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light"><title>Bambino</title>
<style>
@font-face{font-family:'Gabarito';font-style:normal;font-weight:700 800;src:url(${SITE}/fonts/gabarito-latin.woff2) format('woff2')}
a{color:${MINT_DEEP}}
@media (max-width:480px){.px{padding-left:20px!important;padding-right:20px!important}.h1{font-size:28px!important}}
</style></head>
<body style="margin:0;padding:0;background:${BG}">
<div style="display:none;max-height:0;overflow:hidden;color:${BG}">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${BG}"><tr><td align="center">
<!--[if mso]><table role="presentation" width="600" align="center" cellpadding="0" cellspacing="0"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;font-family:${SANS};color:${INK}">
<tr><td class="px" style="padding:28px 28px 8px"><a href="${SITE}" style="text-decoration:none"><img src="${SITE}/email-logo.png" width="172" height="40" alt="bambino" style="display:block;border:0;width:172px;height:40px"></a></td></tr>
<tr><td class="px" style="padding:20px 28px 8px">${body}</td></tr>
<tr><td class="px" style="padding:0 28px 32px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${footer}</table></td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table></body></html>`;
}

const button = (href, label) =>
  `<a href="${href}" style="display:inline-block;background:${INK};color:#ffffff;text-decoration:none;font-family:${TITLE_FONT};font-weight:700;font-size:17px;padding:14px 28px;border-radius:999px">${esc(label)}</a>`;

const h1 = (text) =>
  `<h1 class="h1" style="margin:0 0 12px;font-family:${TITLE_FONT};font-weight:800;font-size:34px;line-height:1.12;letter-spacing:-0.5px;color:${INK}">${esc(text)}</h1>`;

const lead = (text) =>
  `<p style="margin:0 0 24px;font-size:17px;line-height:1.55;color:${INK_SOFT}">${text}</p>`;

/** The double opt-in email. */
export function confirmEmail({ link, address }) {
  const body = `${h1('Confirm your email')}
${lead('Tap the button to start getting five baby name ideas from Bambino every Friday.')}
<p style="margin:0 0 24px">${button(link, 'Confirm my email')}</p>
<p style="margin:0 0 8px;font-size:14px;line-height:1.5;color:${INK_SOFT}">If you didn’t sign up, ignore this email and you won’t hear from us. The link works for 7 days.</p>`;
  const footer = footerHtml(address, { unsubscribe: false });
  return {
    subject: 'Confirm your email for Bambino name ideas',
    html: shell({ preheader: 'Tap the button to confirm your email.', body, footer }),
    text: `Confirm your email\n\nOpen this link to start getting five baby name ideas from Bambino every Friday:\n${link}\n\nIf you didn't sign up, ignore this email and you won't hear from us. The link works for 7 days.\n\nBambino · ${address} · hello@bambinobaby.xyz\n`,
  };
}

/** The confirm email for the Android waitlist (bambinobaby.xyz/android/). */
export function androidConfirmEmail({ link, address }) {
  const body = `${h1('Confirm your email')}
${lead('Tap the button and we’ll email you the Google Play link once Bambino is on Android. That’s the only email you’ll get from this list.')}
<p style="margin:0 0 24px">${button(link, 'Confirm my email')}</p>
<p style="margin:0 0 8px;font-size:14px;line-height:1.5;color:${INK_SOFT}">If you didn’t sign up, ignore this email and you won’t hear from us. The link works for 7 days.</p>`;
  const footer = footerHtml(address, { unsubscribe: false });
  return {
    subject: 'Confirm your email for Bambino on Android',
    html: shell({ preheader: 'Tap the button to confirm your email.', body, footer }),
    text: `Confirm your email\n\nOpen this link and we'll email you the Google Play link once Bambino is on Android. That's the only email you'll get from this list:\n${link}\n\nIf you didn't sign up, ignore this email and you won't hear from us. The link works for 7 days.\n\nBambino · ${address} · hello@bambinobaby.xyz\n`,
  };
}

/** Issue n of the weekly email: { subject, previewText, html, text, theme, names }. */
export function buildIssue(n, { address }) {
  const { names: all } = data();
  const { list, slugs } = pickIssue(n);
  const people = slugs.map((s) => ({ slug: s, ...all.names[s] }));
  const listUrl = `${SITE}/names/${list.slug}/`;
  const fact = couplesFact(n);
  const preview = `${people
    .slice(0, -1)
    .map((p) => p.name)
    .join(', ')} and ${people.at(-1).name}, with what they mean.`;

  const nameBlocks = people
    .map((p) => {
      const url = `${SITE}/names/${p.slug}/`;
      const [c, r] = bestRank(p, all) ?? [];
      const meta = [p.phonetic, GENDER[p.gender]].filter(Boolean).join(' · ');
      return `<tr><td style="border-top:1px solid ${BORDER};padding:18px 0;vertical-align:top">
<a href="${url}" style="text-decoration:none;color:${INK}"><span style="font-family:${TITLE_FONT};font-weight:800;font-size:24px;line-height:1.2;color:${INK}">${esc(p.name)}</span></a>
${meta ? `<div style="margin:2px 0 6px;font-size:13px;color:${INK_SOFT}">${esc(meta)}</div>` : ''}
<div style="font-size:15px;line-height:1.5;color:${INK_SOFT}">${esc(shortMeaning(p.meaning))}</div>
</td>
<td width="92" style="border-top:1px solid ${BORDER};padding:18px 0 18px 12px;vertical-align:top;text-align:right;white-space:nowrap">${
        r
          ? `<div style="font-family:${TITLE_FONT};font-weight:800;font-size:22px;line-height:1.2;color:${INK}">#${fmt(r)}</div><div style="font-size:12px;color:${INK_SOFT}">in ${c === 'us' ? 'the US' : c === 'uk' ? 'the UK' : 'Australia'}</div>`
          : ''
      }</td></tr>`;
    })
    .join('\n');

  const body = `<p style="margin:0 0 10px;font-family:${TITLE_FONT};font-weight:700;font-size:13px;letter-spacing:1px;text-transform:uppercase;color:${MINT_DEEP}">This week’s name ideas</p>
${h1(list.title)}
${lead(esc(list.intro))}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${nameBlocks}
<tr><td colspan="2" style="border-top:1px solid ${BORDER};padding:18px 0 28px"><a href="${listUrl}" style="font-family:${TITLE_FONT};font-weight:700;font-size:16px;color:${MINT_DEEP};text-decoration:none">See all ${list.rows.length} names on the website &rarr;</a></td></tr></table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="background:#ecfdf5;border:1px solid ${BORDER};border-radius:18px;padding:18px 20px">
<p style="margin:0 0 6px;font-family:${TITLE_FONT};font-weight:700;font-size:13px;letter-spacing:1px;text-transform:uppercase;color:${MINT_DEEP}">From Bambino couples</p>
<p style="margin:0;font-size:15px;line-height:1.55;color:${INK}">${esc(fact)} <a href="${SITE}/names/couples-agree/" style="color:${MINT_DEEP};font-weight:600">See the full list</a>.</p>
</td></tr></table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:36px 0 32px">
<p style="margin:0 0 6px;font-family:${TITLE_FONT};font-weight:800;font-size:24px;line-height:1.2;color:${INK}">Find a name you both love.</p>
<p style="margin:0 0 18px;font-size:15px;line-height:1.5;color:${INK_SOFT}">${esc(INTRO)}</p>
<a href="${APP_LINK}" style="text-decoration:none"><img src="${SITE}/email-app-store.png" width="181" height="60" alt="Download on the App Store" style="display:inline-block;border:0;width:181px;height:60px"></a>
</td></tr></table>`;

  const text = [
    list.title,
    '',
    list.intro,
    '',
    ...people.flatMap((p) => [
      `${p.name}${p.phonetic ? ` (${p.phonetic})` : ''}, ${GENDER[p.gender] ?? ''}`,
      shortMeaning(p.meaning),
      ranksLine(p, all),
      `${SITE}/names/${p.slug}/`,
      '',
    ]),
    `See all ${list.rows.length}: ${listUrl}`,
    '',
    `From Bambino couples: ${fact}`,
    `${SITE}/names/couples-agree/`,
    '',
    INTRO,
    `Get Bambino for iPhone: ${APP_LINK}`,
    '',
    '---',
    "You're getting this because you signed up for name ideas at bambinobaby.xyz.",
    'Unsubscribe: {{{RESEND_UNSUBSCRIBE_URL}}}',
    `Bambino · ${address} · hello@bambinobaby.xyz`,
  ]
    .filter((l) => l !== null)
    .join('\n');

  return {
    subject: list.title,
    previewText: preview,
    html: shell({ preheader: preview, body, footer: footerHtml(address) }),
    text,
    theme: list.slug,
    names: people.map((p) => p.name),
  };
}
