#!/usr/bin/env node
/**
 * Builds the static bambinobaby.xyz site into website/public.
 *
 * The privacy policy, terms and support page are written in Markdown
 * (src/privacy.md, src/terms.md, src/support.md) and rendered into the
 * shared layout. The App Store listing and the app link to these URLs.
 *
 * Usage: node website/build.mjs
 */
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { signupForm, writeAndroidPages, writeNewsletterPages } from './newsletter/site.mjs';
import { writeGame } from './game.mjs';
import { llmsGuides, longDate, writeComparisons, writeNames, writeReport, writeStudy } from './names.mjs';

const SITE_DIR = dirname(fileURLToPath(import.meta.url));
const SRC = join(SITE_DIR, 'src');
const OUT = join(SITE_DIR, 'public');

// Keep in sync with constants/links.ts.
const APP_STORE_ID = '6773164657';
const APP_STORE_URL = `https://apps.apple.com/app/id${APP_STORE_ID}`;
// App Store Connect campaign link (Analytics > Acquisition > Campaigns): pt is
// the provider token, ct names the source. Links on the site count as "website".
const APP_STORE_PT = '128900222';
const APP_STORE_LINK = `https://apps.apple.com/app/apple-store/id${APP_STORE_ID}?pt=${APP_STORE_PT}&ct=website&mt=8`;
// Safari's own "Get Bambino" banner at the top of the page. Its taps never reach
// stats.js, so it carries its own campaign token to be counted by Apple.
const SMART_BANNER = `app-id=${APP_STORE_ID}, affiliate-data=pt=${APP_STORE_PT}&amp;ct=website-banner&amp;mt=8`;
const EMAIL = 'hello@bambinobaby.xyz';
const DEVELOPER = 'George Fairbairn';
const SITE_URL = 'https://bambinobaby.xyz';

// Keep in sync with constants/links.ts.
const PRIVACY_URL = '/privacy/';
const TERMS_URL = '/terms/';
const SUPPORT_URL = '/support/';

const escapeHtml = (s) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Real App Store reviews (all 5 stars, Jul-Aug 2026), quoted word for word:
// a whole sentence or the whole review, never reworded or tidied up. Pull
// them with App Store Connect (or the Expo connector's appstore_reviews).
// Only ever add genuine reviews. Mirrors constants/app-reviews.ts in the app.
const REVIEWS = [
  {
    author: 'NCJACKS1',
    text: 'The matching feature made choosing names so much more fun and stopped us endlessly sending lists back and forth.',
  },
  {
    author: 'bodger66',
    text: 'So many choices of names and love the fact that I can share with my partner in such a simple way.',
  },
  {
    author: 'BellaK22',
    text: 'Really easy to use, a great selection of names with helpful filters & a fun way to find a match with your partner',
  },
  {
    author: 'Jmbond93',
    text: 'There’s a great depth of information for each name, making it much easier to compare options and learn about their meanings and origins.',
  },
  {
    author: 'pingerpleasemary',
    text: 'It’s also great fun swiping through the names and learning about the origins.',
  },
  {
    author: 'Goose91094',
    text: 'Super clean app and easy to use. I love the filters on origin of names so you can tweak the names to your preference!',
  },
  {
    author: 'shawthorne93',
    text: 'Works perfectly, easy to use and gave us some unique ideas for names.',
  },
];

const STAR =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l2.94 5.96 6.56.95-4.75 4.63 1.12 6.54L12 17.5l-5.87 3.08 1.12-6.54L2.5 9.41l6.56-.95z"/></svg>';

const REVIEW_LIST = REVIEWS.map(
  ({ author, text }) => `<li>
          <figure>
            <div class="stars" role="img" aria-label="5 out of 5 stars">${STAR.repeat(5)}</div>
            <blockquote>“${escapeHtml(text)}”</blockquote>
            <figcaption>${escapeHtml(author)}<span> · App Store review</span></figcaption>
          </figure>
        </li>`,
).join('\n        ');

// Apple's official badge artwork, shared with the ads (ads/public/app-store-badge.svg).
const APP_STORE_BADGE = `<a class="app-store-badge" href="${APP_STORE_LINK}">
        <img src="/app-store-badge.svg" alt="Download on the App Store" width="180" height="60">
      </a>`;

// Name lists linked from every page's footer (#785): the homepage is the page
// Google crawls most, and these give it a path to the name pages.
const FOOTER_LISTS = [
  ['baby-names-2027', 'Baby names 2027'],
  ['top-girl-names-us', 'Top girl names'],
  ['top-boy-names-us', 'Top boy names'],
  ['gender-neutral-names', 'Gender-neutral names'],
  ['rising-girl-names-us', 'Rising girl names'],
  ['rising-boy-names-us', 'Rising boy names'],
  ['california-baby-names', 'California'],
  ['texas-baby-names', 'Texas'],
]
  .map(([slug, label]) => `        <a href="/names/${slug}/">${label}</a>`)
  .join('\n');

// Pages listed in the sitemaps, filled in as they are written: path -> hash of the HTML.
const SITEMAP = new Map();

// schema.org data for search engines and AI assistants, as a JSON-LD script tag.
// An array gives one script tag per item.
const jsonLd = (data) =>
  [data]
    .flat()
    .map(
      (item) =>
        `<script type="application/ld+json">${JSON.stringify(item).replace(/</g, '\\u003c')}</script>`,
    )
    .join('\n  ');

const DEFAULT_OG = {
  src: '/og-image.jpg',
  alt: 'Bambino: Find a name you both love. A swipe card for the name Ivy in the app.',
};

function layout({
  title,
  description,
  path,
  body,
  structuredData,
  noindex = false,
  ogImage = DEFAULT_OG,
}) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}">
  <meta name="author" content="${DEVELOPER}">${noindex ? '\n  <meta name="robots" content="noindex">' : ''}
  <meta name="apple-itunes-app" content="${SMART_BANNER}">
  <meta name="p:domain_verify" content="3c39a785934a34ef832ab7e01a94d3bc">
  <meta name="theme-color" content="#34d399">
  <link rel="canonical" href="${SITE_URL}${path}">
  <link rel="icon" type="image/png" href="/favicon.png">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="Bambino">
  <meta property="og:title" content="${escapeHtml(title)}">
  <meta property="og:description" content="${escapeHtml(description)}">
  <meta property="og:url" content="${SITE_URL}${path}">
  <meta property="og:image" content="${SITE_URL}${ogImage.src}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="${escapeHtml(ogImage.alt)}">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="preload" href="/fonts/gabarito-latin.woff2" as="font" type="font/woff2" crossorigin>
  <script>try{var t=localStorage.getItem('theme');document.documentElement.dataset.theme=t==='dark'||t==='light'?t:matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}catch(e){}</script>
  <link rel="stylesheet" href="/styles.css">
  <script src="/stats.js" defer></script>
  <script src="/theme.js" defer></script>
${structuredData ? `  ${jsonLd(structuredData)}\n` : ''}</head>
<body>
  <header class="site-header">
    <div class="wrap">
      <a class="brand" href="/" aria-label="Bambino home"><img src="/icon.png" alt="" width="36" height="36"><span class="brand-word">bambino</span></a>
      <nav class="site-nav" aria-label="Main">
        <a href="/names/" aria-label="Baby names"><span class="nav-long">Baby names</span><span class="nav-short">Names</span></a>
        <a class="nav-cta" href="${APP_STORE_LINK}">Get the app</a>
        <button class="theme-btn" type="button" aria-label="Switch to dark mode"><svg viewBox="0 0 24 24" aria-hidden="true"><mask id="theme-mask"><rect width="24" height="24" fill="#fff"/><circle class="theme-bite" cx="25" cy="3" r="7" fill="#000"/></mask><circle class="theme-core" cx="12" cy="12" r="5" fill="currentColor" mask="url(#theme-mask)"/><g class="theme-rays" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 1.5v2.5M12 20v2.5M1.5 12h2.5M20 12h2.5M4.6 4.6l1.8 1.8M17.6 17.6l1.8 1.8M4.6 19.4l1.8-1.8M17.6 6.4l1.8-1.8"/></g></svg></button>
      </nav>
    </div>
  </header>
  <main>
${body}
  </main>
  <footer class="site-footer">
    <div class="wrap footer-lists">
      <span class="footer-label">Popular lists</span>
      <nav aria-label="Popular name lists">
${FOOTER_LISTS}
      </nav>
    </div>
    <div class="wrap">
      <span>© ${new Date().getFullYear()} ${DEVELOPER}</span>
      <nav aria-label="Footer">
        <a href="/names/">Baby names</a>
        <a href="/do-we-agree/">Do we agree? (name game)</a>
        <a href="${APP_STORE_LINK}">App Store</a>
        <a href="${PRIVACY_URL}">Privacy Policy</a>
        <a href="${TERMS_URL}">Terms of Service</a>
        <a href="${SUPPORT_URL}">Support</a>
        <a href="/press/">Press</a>
        <a href="mailto:${EMAIL}">${EMAIL}</a>
      </nav>
    </div>
  </footer>
</body>
</html>
`;
}

function write(path, html, { sitemap = true } = {}) {
  if (sitemap) {
    // The banner tag isn't page content, so its tracking tokens don't count as a
    // change (else every page's <lastmod> would move at once).
    // The footer's copyright year is pinned for the same reason: otherwise every
    // page looks changed on New Year's Day.
    const content = html
      .replace(SMART_BANNER, `app-id=${APP_STORE_ID}`)
      .replace(/<span>© \d{4} /, '<span>© 2026 ');
    const hash = createHash('sha256').update(content).digest('hex').slice(0, 16);
    SITEMAP.set(`/${path}${path ? '/' : ''}`, hash);
  }
  const file = join(OUT, path, 'index.html');
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, html);
  console.log(`  ${join('public', path, 'index.html')}`);
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

for (const file of readdirSync(SRC)) {
  if (file !== 'fonts' && file !== 'cards' && !/\.(html|md)$/.test(file))
    copyFileSync(join(SRC, file), join(OUT, file));
}
// Self-hosted fonts (see src/fonts/README.md).
cpSync(join(SRC, 'fonts'), join(OUT, 'fonts'), {
  recursive: true,
  filter: (path) => !path.endsWith('.md'),
});

// Printable partner cards, linked by email only (see README, "Partner cards").
cpSync(join(SRC, 'cards'), join(OUT, 'cards'), { recursive: true });

const home = readFileSync(join(SRC, 'home.html'), 'utf8')
  .replaceAll('{{APP_STORE_BADGE}}', APP_STORE_BADGE)
  .replaceAll('{{EMAIL}}', EMAIL)
  .replaceAll('{{REVIEWS}}', REVIEW_LIST)
  .replaceAll('{{APP_STORE_URL}}', APP_STORE_LINK)
  .replaceAll('{{NEWSLETTER}}', signupForm({ variant: 'home', source: 'home', esc: escapeHtml }));

write(
  '',
  layout({
    title: 'Bambino: the baby name app for couples',
    description:
      'Bambino helps couples choose a baby name together. Swipe through baby names and find matches with your partner.',
    path: '/',
    body: home,
    structuredData: {
      '@context': 'https://schema.org',
      '@type': 'MobileApplication',
      name: 'Bambino',
      description:
        'Bambino helps couples choose a baby name together. Swipe through baby names and find matches with your partner.',
      operatingSystem: 'iOS',
      applicationCategory: 'LifestyleApplication',
      url: SITE_URL,
      downloadUrl: APP_STORE_URL,
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
      author: { '@type': 'Person', name: DEVELOPER },
    },
  }),
);

// Share kit for instructors, doulas and group organisers. The QR code and the
// flyer's printed link use SHARE_URL, which _redirects sends to the App Store.
const SHARE_URL = `${SITE_URL}/app`;
const share = readFileSync(join(SRC, 'share.html'), 'utf8')
  .replaceAll('{{EMAIL}}', EMAIL)
  .replaceAll('{{SHARE_URL}}', SHARE_URL);

write(
  'share',
  layout({
    title: 'Share Bambino | Bambino',
    description:
      'A QR code, printable flyer, social image and ready-made posts for sharing Bambino.',
    path: '/share/',
    body: share,
  }),
);

// Press page (/press/): swipe-study figures, facts, images and contact.
// The figures come from the same file as /names/couples-agree/, so they
// refresh with each study run.
const numberWord = (n) =>
  ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][n] ?? String(n);
const STUDY_DATA = JSON.parse(readFileSync(join(SITE_DIR, 'data', 'swipe-study.json'), 'utf8'));
// Top five names, skipping spelling twins (Nora and Norah) so the list reads well.
const studyNames = (rows) => {
  const key = (name) => name.toLowerCase().replace(/h$/, '');
  return rows
    .map((r) => r.name)
    .filter((name, i, all) => all.findIndex((other) => key(other) === key(name)) === i)
    .slice(0, 5)
    .join(', ');
};
const press = readFileSync(join(SRC, 'press.html'), 'utf8')
  .replaceAll('{{SWIPES}}', `${Math.round(STUDY_DATA.totals.swipesRounded / 1000)},000`)
  .replaceAll('{{STUDY_DATE}}', longDate(STUDY_DATA.generatedAt))
  .replaceAll('{{ONE_IN}}', numberWord(Math.round(100 / STUDY_DATA.totals.partnerAlsoLikedPct)))
  .replaceAll('{{LIKE_ONE_IN}}', String(Math.round(100 / STUDY_DATA.totals.likePct)))
  .replaceAll('{{AGREE}}', escapeHtml(studyNames(STUDY_DATA.agree)))
  .replaceAll('{{DIVISIVE}}', escapeHtml(studyNames(STUDY_DATA.divisive)))
  .replaceAll('{{DEVELOPER}}', escapeHtml(DEVELOPER))
  .replaceAll('{{APP_STORE_LINK}}', APP_STORE_LINK.replace('ct=website', 'ct=press'))
  .replaceAll('{{EMAIL}}', EMAIL);

write(
  'press',
  layout({
    title: 'Press | Bambino',
    description:
      'Bambino for journalists: figures from the swipe study on which baby names couples agree on, facts about the app, images and contact.',
    path: '/press/',
    body: press,
  }),
);

// The flyer is its own page (no site header or footer) so it prints cleanly.
write('share/flyer', readFileSync(join(SRC, 'flyer.html'), 'utf8'), { sitemap: false });

// Baby name pages and lists (/names/), from website/data/names.json.
writeNames({ layout, write, esc: escapeHtml, badge: APP_STORE_BADGE, siteUrl: SITE_URL });
writeStudy({ layout, write, esc: escapeHtml, badge: APP_STORE_BADGE, siteUrl: SITE_URL });
writeReport({ layout, write, esc: escapeHtml, badge: APP_STORE_BADGE, siteUrl: SITE_URL, out: OUT });
writeComparisons({ layout, write, esc: escapeHtml, badge: APP_STORE_BADGE, siteUrl: SITE_URL });

// "Do we agree?", the two-player name game (/do-we-agree/).
writeGame({
  layout,
  write,
  esc: escapeHtml,
  badge: APP_STORE_BADGE,
  siteUrl: SITE_URL,
  outDir: OUT,
  // Its own App Store campaign, so installs from the game show up separately.
  appLink: APP_STORE_LINK.replace('ct=website', 'ct=do-we-agree'),
});

// Weekly name-ideas email: confirm and thank-you pages (only with NEWSLETTER=on).
writeNewsletterPages({ layout, write });

// Android waitlist (/android/): where /app sends Android phones until Google Play.
writeAndroidPages({
  layout,
  write,
  badge: APP_STORE_BADGE.replace('ct=website', 'ct=android-page'),
});

// Just enough Markdown for the legal and support pages: headings, paragraphs,
// bullet lists, **bold**, *italic*, [links](url), and bare email addresses.
function inline(text) {
  return escapeHtml(text)
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '<a href="$2">$1</a>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>')
    .replace(/(^|[\s(>])([\w.+-]+@[\w-]+\.[\w.]+\w)/g, '$1<a href="mailto:$2">$2</a>');
}

function markdown(source) {
  const html = [];
  for (const block of source.trim().split(/\n\s*\n/)) {
    const lines = block.split('\n');
    const heading = /^(#{1,3}) (.*)$/.exec(block);
    if (heading && lines.length === 1) {
      const level = heading[1].length;
      html.push(`<h${level}>${inline(heading[2])}</h${level}>`);
    } else if (lines.every((line) => line.startsWith('- '))) {
      html.push(
        `<ul>\n${lines.map((line) => `  <li>${inline(line.slice(2))}</li>`).join('\n')}\n</ul>`,
      );
    } else {
      html.push(`<p>${inline(lines.join(' '))}</p>`);
    }
  }
  return html.join('\n');
}

const pages = [
  {
    path: 'privacy',
    title: 'Privacy Policy',
    description: 'What Bambino collects, how it is used, who it is shared with, and your rights.',
  },
  {
    path: 'terms',
    title: 'Terms of Service',
    description: 'The terms that govern your use of the Bambino app.',
  },
  {
    path: 'support',
    title: 'Support',
    description: 'Answers to common questions about Bambino, and how to reach us.',
  },
];

// The support page's "### Question" headings and the paragraphs under them,
// as schema.org FAQPage data.
function faq(source) {
  const items = [];
  for (const block of source.trim().split(/\n\s*\n/)) {
    const question = /^### (.*)$/.exec(block);
    if (question) items.push({ question: question[1], answer: [] });
    else if (/^#/.test(block)) items.push(null);
    else if (items.at(-1)) items.at(-1).answer.push(block.replace(/\n- /g, ' ').replace(/^- /, ''));
  }
  const strip = (text) => text.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/\*+/g, '');
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.filter(Boolean).map(({ question, answer }) => ({
      '@type': 'Question',
      name: strip(question),
      acceptedAnswer: { '@type': 'Answer', text: strip(answer.join(' ')) },
    })),
  };
}

for (const page of pages) {
  const source = readFileSync(join(SRC, `${page.path}.md`), 'utf8');
  write(
    page.path,
    layout({
      title: `${page.title} | Bambino`,
      description: page.description,
      path: `/${page.path}/`,
      body: `    <article class="prose wrap">\n${markdown(source)}\n    </article>`,
      structuredData: page.path === 'support' ? faq(source) : undefined,
    }),
  );
}

// llms.txt: the hand-written summary in src, plus the name guides built from data.
writeFileSync(
  join(OUT, 'llms.txt'),
  `${readFileSync(join(SRC, 'llms.txt'), 'utf8').trimEnd()}\n\n${llmsGuides(SITE_URL)}`,
);

// Crawlers, AI assistants included, may read everything; the sitemaps list the pages.
// sitemap.xml is an index of one sitemap per section, so Search Console reports
// how much of each section is indexed. Each page's <lastmod> is the day its HTML
// last changed: data/page-dates.json keeps a hash and date per page, and this
// build moves the date only when the hash changes (commit the file with the pages).
{
  const datesFile = join(SITE_DIR, 'data', 'page-dates.json');
  const before = existsSync(datesFile) ? JSON.parse(readFileSync(datesFile, 'utf8')) : {};
  const today = new Date().toISOString().slice(0, 10);
  const dates = {};
  // Netlify's HTML differs from the committed pages (NEWSLETTER=on adds the
  // signup form), so there the committed dates are used as they are.
  const onNetlify = process.env.NETLIFY === 'true';
  for (const [path, hash] of [...SITEMAP].sort(([a], [b]) => a.localeCompare(b))) {
    if (onNetlify) dates[path] = before[path] ?? { hash, date: today };
    else dates[path] = before[path]?.hash === hash ? before[path] : { hash, date: today };
  }
  if (!onNetlify) writeFileSync(datesFile, `${JSON.stringify(dates, null, 1)}\n`);

  const nameSlugs = new Set(
    Object.keys(JSON.parse(readFileSync(join(SITE_DIR, 'data', 'names.json'), 'utf8')).names),
  );
  const section = (path) => {
    const m = path.match(/^\/names\/([^/]+)\/$/);
    if (!m) return 'pages';
    if (nameSlugs.has(m[1])) return 'names';
    return m[1].includes('-or-') ? 'compare' : 'lists';
  };
  const sections = { pages: [], names: [], lists: [], compare: [] };
  for (const path of Object.keys(dates)) sections[section(path)].push(path);

  const index = [];
  for (const [name, paths] of Object.entries(sections)) {
    if (!paths.length) continue;
    const file = `sitemap-${name}.xml`;
    writeFileSync(
      join(OUT, file),
      `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${paths
  .map((path) => `  <url><loc>${SITE_URL}${path}</loc><lastmod>${dates[path].date}</lastmod></url>`)
  .join('\n')}
</urlset>
`,
    );
    const latest = paths.map((path) => dates[path].date).sort().at(-1);
    index.push(`  <sitemap><loc>${SITE_URL}/${file}</loc><lastmod>${latest}</lastmod></sitemap>`);
  }
  writeFileSync(
    join(OUT, 'sitemap.xml'),
    `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${index.join('\n')}
</sitemapindex>
`,
  );
}
writeFileSync(
  join(OUT, 'robots.txt'),
  `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}/sitemap.xml\n`,
);

// Share cards (kit/card, #625): the function at /c/ looks names up in this
// file, built from the app's full name pool. Never committed.
{
  const pool = join(SITE_DIR, '..', 'data', 'names.json');
  const pages = JSON.parse(readFileSync(join(SITE_DIR, 'data', 'names.json'), 'utf8')).names;
  const lite = {};
  for (const n of JSON.parse(readFileSync(pool, 'utf8'))) {
    const key = n.name.toLowerCase();
    if (!lite[key])
      lite[key] = [n.name, n.origin, n.phonetic ?? '', n.meaning ?? '', pages[key] ? 1 : 0];
  }
  writeFileSync(join(SITE_DIR, 'kit', 'card', 'names.json'), JSON.stringify(lite));
  console.log(`  kit/card/names.json: ${Object.keys(lite).length} names`);
}

// Pinterest pins (kit/pins): rendered only where website/package.json's
// packages are installed (Netlify installs them). Never committed.
try {
  const { writePins } = await import('./kit/pins/pins.mjs');
  await import('satori');
  const data = JSON.parse(readFileSync(join(SITE_DIR, 'data', 'names.json'), 'utf8'));
  const count = await writePins({ data, outDir: join(OUT, 'pins'), siteUrl: SITE_URL });
  console.log(`  public/pins: ${count} pins`);
} catch (err) {
  if (err.code !== 'ERR_MODULE_NOT_FOUND') throw err;
  console.log('  public/pins skipped (run npm install in website/ to render them)');
}

console.log('Built website/public');
