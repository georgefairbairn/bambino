/**
 * The emails: the confirm-your-email message and each Monday's issue.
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
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const DATA_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'data');
const SITE = 'https://bambinobaby.xyz';
const APP_LINK = `${SITE}/app`;
const INTRO =
  'Bambino helps couples choose a baby name together. Swipe through baby names and find matches with your partner.';

// The Monday of issue 0. Issue n goes out n weeks later.
export const FIRST_ISSUE = Date.UTC(2026, 11, 21);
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
    names: JSON.parse(readFileSync(join(DATA_DIR, 'names.json'), 'utf8')),
    study: JSON.parse(readFileSync(join(DATA_DIR, 'swipe-study.json'), 'utf8')),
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

function footerHtml(address) {
  return `<tr><td style="padding:20px 24px 8px;font-size:12px;line-height:1.6;color:#6b5b7b;text-align:center">
You’re getting this because you signed up for name ideas at bambinobaby.xyz.<br>
<a href="{{{RESEND_UNSUBSCRIBE_URL}}}" style="color:#6b5b7b">Unsubscribe</a> in one tap, any time.<br>
Bambino · ${esc(address)} · <a href="mailto:hello@bambinobaby.xyz" style="color:#6b5b7b">hello@bambinobaby.xyz</a>
</td></tr>`;
}

function shell({ preheader, body, footer }) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>Bambino</title></head>
<body style="margin:0;padding:0;background:#eef3f0">
<div style="display:none;max-height:0;overflow:hidden;color:#eef3f0">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef3f0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#2d1b4e">
<tr><td style="background:#ffffff;border-radius:20px;overflow:hidden">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
<tr><td style="background:#ecfdf5;padding:20px 28px"><a href="${SITE}" style="text-decoration:none;font-family:Georgia,serif;font-weight:bold;font-size:24px;color:#059669">bambino</a></td></tr>
<tr><td style="padding:24px 28px 28px">${body}</td></tr>
</table></td></tr>
${footer}
</table></td></tr></table></body></html>`;
}

const button = (href, label) =>
  `<a href="${href}" style="display:inline-block;background:#2d1b4e;color:#ffffff;text-decoration:none;font-weight:bold;font-size:16px;padding:14px 26px;border-radius:999px">${esc(label)}</a>`;

/** The double opt-in email. */
export function confirmEmail({ link, address }) {
  const body = `<h1 style="margin:0 0 12px;font-size:26px;line-height:1.2">Confirm your email</h1>
<p style="margin:0 0 20px;font-size:16px;line-height:1.5;color:#5a4a6b">Tap the button to start getting five baby name ideas from Bambino every Monday.</p>
<p style="margin:0 0 20px">${button(link, 'Confirm my email')}</p>
<p style="margin:0;font-size:14px;line-height:1.5;color:#6b5b7b">If you didn’t sign up, ignore this email and you won’t hear from us. The link works for 7 days.</p>`;
  const footer = `<tr><td style="padding:20px 24px 8px;font-size:12px;line-height:1.6;color:#6b5b7b;text-align:center">Bambino · ${esc(address)} · hello@bambinobaby.xyz</td></tr>`;
  return {
    subject: 'Confirm your email for Bambino name ideas',
    html: shell({ preheader: 'One tap and you’re in.', body, footer }),
    text: `Confirm your email\n\nOpen this link to start getting five baby name ideas from Bambino every Monday:\n${link}\n\nIf you didn't sign up, ignore this email and you won't hear from us. The link works for 7 days.\n\nBambino · ${address} · hello@bambinobaby.xyz\n`,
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
      const ranks = ranksLine(p, all);
      return `<tr><td style="border-top:1px solid #d9f2e4;padding:16px 0">
<p style="margin:0 0 4px;font-size:24px;font-weight:800;line-height:1.2"><a href="${url}" style="color:#2d1b4e;text-decoration:none">${esc(p.name)}</a> <span style="font-size:14px;font-weight:normal;color:#6b5b7b">${esc(p.phonetic ?? '')}${p.phonetic ? ' · ' : ''}${GENDER[p.gender] ?? ''}</span></p>
<p style="margin:0 0 6px;font-size:15px;line-height:1.5">${esc(shortMeaning(p.meaning))}</p>
${ranks ? `<p style="margin:0;font-size:13px;color:#6b5b7b">${esc(ranks)}</p>` : ''}
</td></tr>`;
    })
    .join('\n');

  const body = `<h1 style="margin:0 0 10px;font-size:28px;line-height:1.15">${esc(list.title)}</h1>
<p style="margin:0 0 16px;font-size:16px;line-height:1.5;color:#5a4a6b">${esc(list.intro)}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${nameBlocks}</table>
<p style="margin:4px 0 20px;font-size:15px"><a href="${listUrl}" style="color:#059669;font-weight:bold">See all ${list.rows.length} on the website</a></p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="background:#f7fdf9;border:1px solid #d9f2e4;border-radius:16px;padding:16px 18px">
<p style="margin:0 0 4px;font-size:13px;font-weight:bold;color:#059669">From Bambino couples</p>
<p style="margin:0;font-size:15px;line-height:1.5">${esc(fact)} <a href="${SITE}/names/couples-agree/" style="color:#059669">See the full list</a>.</p>
</td></tr></table>
<p style="margin:24px 0 14px;font-size:15px;line-height:1.5;color:#5a4a6b;text-align:center">${esc(INTRO)}</p>
<p style="margin:0;text-align:center">${button(APP_LINK, 'Get Bambino for iPhone')}</p>`;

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
