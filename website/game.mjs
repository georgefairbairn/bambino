/**
 * /do-we-agree/: "Do we agree?", a baby name game for two (src/do-we-agree.js).
 * The page is static; the script deals names from data/game-pool-v1.json,
 * which is copied next to it (see kit/game/make-pool.mjs).
 */
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SITE = dirname(fileURLToPath(import.meta.url));

const FAQ = [
  [
    'How does Do we agree? work?',
    'You swipe through 20 baby names and send your partner a link. They swipe the same 20 without seeing your picks. Then you both see the names you each liked.',
  ],
  [
    'Can my partner see which names I liked?',
    'Not until they finish their own turn. Your picks travel in the link itself, and the game only shows them once both of you have swiped.',
  ],
  [
    'Is it free? Do we need an account?',
    'It is free and there is nothing to sign up for. Nothing you pick is saved on our side.',
  ],
  [
    'Where do the names come from?',
    'Popular names in the US, the UK and Australia from official birth records, with meanings and origins from the Bambino app.',
  ],
];

export function writeGame({ layout, write, esc, badge, siteUrl, outDir, appLink }) {
  const path = '/do-we-agree/';
  const body = `    <article class="wrap names-page dwa-page">
      <section class="dwa" id="dwa" aria-live="polite" data-app="${esc(appLink)}">
        <div class="dwa-pad">
          <h1 class="dwa-title">Do we agree?</h1>
          <p class="dwa-lede">A baby name game for two. Swipe through 20 names, send your partner a link, and see which names you both like.</p>
          <noscript><p class="dwa-lede">The game needs JavaScript turned on.</p></noscript>
        </div>
      </section>
      <section class="dwa-about">
        <h2>How it works</h2>
        <ol class="dwa-steps">
          <li><strong>Swipe 20 names.</strong> Pick girls, boys or both, then swipe right on the names you like.</li>
          <li><strong>Send your partner the link.</strong> They swipe the same 20 names without seeing your picks.</li>
          <li><strong>See where you agree.</strong> You both get the names you each liked, and can send the result back.</li>
        </ol>
        <aside class="app-cta"><img src="/icon.png" alt="" width="56" height="56"><div><h2>Find a name you both love.</h2><p>Bambino helps couples choose a baby name together. Swipe through baby names and find matches with your partner.</p></div>${badge}</aside>
        <h2>Questions</h2>
        ${FAQ.map(([q, a]) => `<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join('\n        ')}
        <p class="dwa-more">More from Bambino: <a href="/names/couples-agree/">the names couples agree on</a>, <a href="/names/baby-names-2027/">baby names for 2027</a> and <a href="/names/">popular names A to Z</a>.</p>
      </section>
    </article>
    <script src="/do-we-agree.js" defer></script>`;

  write(
    'do-we-agree',
    layout({
      title: 'Do we agree? A baby name game for couples | Bambino',
      description:
        'A free baby name game for two. Swipe through 20 names, send your partner a link, and see which names you both like.',
      path,
      body,
      ogImage: {
        src: '/do-we-agree-og.jpg',
        alt: 'Do we agree? A baby name game for two, from Bambino.',
      },
      structuredData: [
        {
          '@context': 'https://schema.org',
          '@type': 'WebApplication',
          name: 'Do we agree? A baby name game for couples',
          url: `${siteUrl}${path}`,
          applicationCategory: 'GameApplication',
          operatingSystem: 'Any',
          browserRequirements: 'Requires JavaScript',
          offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
          creator: { '@type': 'Organization', name: 'Bambino', url: siteUrl },
        },
        {
          '@context': 'https://schema.org',
          '@type': 'FAQPage',
          mainEntity: FAQ.map(([q, a]) => ({
            '@type': 'Question',
            name: q,
            acceptedAnswer: { '@type': 'Answer', text: a },
          })),
        },
      ],
    }),
  );

  mkdirSync(join(outDir, 'do-we-agree'), { recursive: true });
  copyFileSync(
    join(SITE, 'data', 'game-pool-v1.json'),
    join(outDir, 'do-we-agree', 'pool-v1.json'),
  );
  writeFileSync(join(outDir, 'do-we-agree', 'cards.json'), JSON.stringify(cardDetails()));
}

// The app card's extras for each pool name, rebuilt every deploy (unlike the
// frozen pool): origin with the app's flag, rank and ten-year trend.
// { slug: [origin label, country, rank, [ten ranks, oldest first], meaning] }
function cardDetails() {
  const flags = {};
  const src = readFileSync(join(SITE, '..', 'constants', 'origins.ts'), 'utf8');
  for (const [, key, value] of src.matchAll(/^\s*'?([A-Za-z ]+?)'?: '([^']+)',$/gm))
    flags[key] = value.replace(/\\u\{([0-9A-F]+)\}/gi, (_, hex) =>
      String.fromCodePoint(parseInt(hex, 16)),
    );
  const { names } = JSON.parse(readFileSync(join(SITE, 'data', 'names.json'), 'utf8'));
  const pool = JSON.parse(readFileSync(join(SITE, 'data', 'game-pool-v1.json'), 'utf8'));
  const out = {};
  for (const [slug] of pool) {
    const n = names[slug];
    if (!n) continue;
    const usRank = n.us?.rank.at(-1);
    const [country, series] = usRank && usRank <= 1000 ? ['US', n.us] : ['UK', n.uk];
    const ranks = (series?.rank ?? []).slice(-10);
    const label = `${flags[n.origin] ? `${flags[n.origin]} ` : ''}${n.origin}`;
    out[slug] = [label, country, ranks.at(-1) ?? null, ranks, n.meaning ?? ''];
  }
  return out;
}
