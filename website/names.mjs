/**
 * The /names/ section of bambinobaby.xyz: a page per name, data-driven lists
 * and a hub. The data comes from website/data/names.json, which
 * scripts/website-names-data.py builds from the app's name and popularity data.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { signupForm } from './newsletter/site.mjs';

const DATA = JSON.parse(
  readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'data', 'names.json'), 'utf8'),
);
const {
  latest: LATEST,
  rankLimit: RANK_LIMIT,
  names: NAMES,
  lists: LISTS,
  regions: REGIONS = [],
} = DATA;
const LIST_BY_SLUG = Object.fromEntries(LISTS.map((l) => [l.slug, l]));
const SLUG_BY_NAME = Object.fromEntries(Object.entries(NAMES).map(([slug, n]) => [n.name, slug]));

// "People who like X also like": co-likes from the swipe study
// (insights:swipeStudy alsoLiked; every pair liked by 5+ people). Refresh with
// scripts/website-also-liked.mjs after a study run.
const ALSO_LIKED = JSON.parse(
  readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'data', 'also-liked.json'), 'utf8'),
);
const ALSO_LIKED_MIN = 3;
const ALSO_LIKED_MAX = 6;
// George (2026-12-14): never suggest Wren.
const NEVER_SUGGEST = new Set(['Wren']);

/** Slugs of names people who liked n also liked: pages we have, mostly given to the same sex. */
export function alsoLiked(n) {
  const out = (ALSO_LIKED.names[n.name] ?? [])
    .filter((name) => !NEVER_SUGGEST.has(name))
    .map((name) => SLUG_BY_NAME[name])
    .filter((s) => s && NAMES[s].name !== n.name)
    // series = the sex the name is mostly given to (gender 'N' is broad: Anna, Adam).
    .filter((s) => NAMES[s].series === n.series)
    .slice(0, ALSO_LIKED_MAX);
  return out.length >= ALSO_LIKED_MIN ? out : [];
}

const COUNTRY = {
  us: { label: 'US', place: 'the US', css: 'us', color: '#059669' },
  uk: { label: 'UK', place: 'the UK', css: 'uk', color: '#a78bfa' },
  au: { label: 'AU', place: 'Australia', css: 'au', color: '#ff5c8a' },
};
const SOURCES =
  'Sources: US Social Security Administration; Office for National Statistics and National Records of Scotland; New South Wales, Victoria and Queensland birth registries. UK figures cover England, Wales and Scotland. Australian figures add up the top 100 lists those three states publish, so ranks lower down the list are approximate.';
const GENDER_LABEL = { F: 'Girl name', M: 'Boy name', N: 'Gender-neutral name' };

const fmt = (n) => n.toLocaleString('en-US');

/** [rank, count] for a country and year, or nulls. */
function at(name, country, year = LATEST[country]) {
  const s = name[country];
  if (!s) return [null, null];
  const i = year - s.start;
  return [s.rank[i] ?? null, s.count[i] ?? null];
}

const ranked = (country, rank) => rank != null && rank <= RANK_LIMIT[country];
const rankText = (country, rank) =>
  ranked(country, rank) ? `#${rank}` : `outside the top ${fmt(RANK_LIMIT[country])}`;

function years(name, country) {
  const s = name[country];
  if (!s) return [];
  return s.rank.map((r, i) => [s.start + i, r]).filter(([, r]) => r != null);
}

function peak(name, country, from = 0, to = 9999) {
  let best = null;
  for (const [y, r] of years(name, country)) {
    if (y >= from && y <= to && (!best || r < best[1])) best = [y, r];
  }
  return best;
}

function low(name, country, from, to) {
  let worst = null;
  for (let y = from; y <= to; y++) {
    const r = at(name, country, y)[0] ?? 99999;
    if (!worst || r > worst[1]) worst = [y, r];
  }
  return worst;
}

/** A few plain sentences on how the name's popularity has moved. */
function story(n) {
  const out = [];
  const name = n.name;
  if (n.gender === 'N') {
    out.push(
      `These figures are for ${name} as a ${n.series === 'F' ? 'girl' : 'boy'}'s name, its more common use.`,
    );
  }
  const [usRank, usCount] = at(n, 'us');
  if (usCount) {
    const [py, pr] = peak(n, 'us');
    const since = LATEST.us - 10;
    const [then] = at(n, 'us', since);
    const lastPeak = years(n, 'us').findLast(([, r]) => r === pr)[0];
    if (usRank === pr) {
      out.push(
        `In the US, ${name} ranked #${usRank} in ${LATEST.us}, with ${fmt(usCount)} babies given the name. It has never ranked higher since records began in 1880${py < LATEST.us ? `, and first reached #${pr} in ${py}` : ''}.`,
      );
    } else {
      const best =
        lastPeak === py
          ? `${name} was most popular in ${py}, when it ranked #${pr}`
          : `${name}'s highest rank is #${pr}, which it last held in ${lastPeak}`;
      out.push(
        `In the US, ${best}. In ${LATEST.us} it was ${rankText('us', usRank)}, with ${fmt(usCount)} babies given the name.`,
      );
    }
    if (usRank !== pr && ranked('us', usRank)) {
      const ratio = (then ?? 5000) / usRank;
      if (ratio > 1.5) out.push(`It has climbed from ${rankText('us', then)} in ${since}.`);
      else if (ratio < 0.67) out.push(`It has fallen from #${then} in ${since}.`);
      else out.push(`Its rank has not changed much in the last ten years.`);
    }
  }
  const [ukRank] = at(n, 'uk');
  if (ranked('uk', ukRank)) {
    const first = years(n, 'uk')[0];
    const [fy, fr] = first;
    const move =
      fr / ukRank > 1.3
        ? `up from ${rankText('uk', fr)}`
        : ukRank / fr > 1.3
          ? `down from #${fr}`
          : null;
    out.push(`In the UK it ranked #${ukRank} in ${LATEST.uk}${move ? `, ${move} in ${fy}` : ''}.`);
  }
  const [auRank] = at(n, 'au');
  if (ranked('au', auRank)) out.push(`In Australia it was #${auRank} in ${LATEST.au}.`);
  return out.join(' ');
}

function chart(n, esc) {
  const W = 880;
  const H = 300;
  const [L, R, T, B] = [72, 16, 14, 34];
  const series = ['us', 'uk', 'au'].filter((c) => years(n, c).some(([, r]) => r <= 2000));
  const firstYear = Math.min(...series.map((c) => years(n, c).find(([, r]) => r <= 2000)[0]));
  const x0 = Math.min(Math.floor(firstYear / 20) * 20, 1980);
  const x1 = Math.max(...Object.values(LATEST));
  const X = (y) => L + ((y - x0) / (x1 - x0)) * (W - L - R);
  const Y = (r) => T + (Math.log10(Math.min(r, 2000)) / Math.log10(2000)) * (H - T - B);
  const parts = [];
  for (const r of [1, 10, 100, 1000]) {
    parts.push(
      `<line x1="${L}" x2="${W - R}" y1="${Y(r).toFixed(1)}" y2="${Y(r).toFixed(1)}" class="grid"/>`,
      `<text x="${L - 8}" y="${(Y(r) + 4).toFixed(1)}" text-anchor="end" class="axis">#${r}</text>`,
    );
  }
  const step = x1 - x0 > 80 ? 20 : 10;
  for (let y = Math.ceil(x0 / step) * step; y <= x1; y += step) {
    parts.push(
      `<text x="${X(y).toFixed(1)}" y="${H - 6}" text-anchor="middle" class="axis">${y}</text>`,
    );
  }
  for (const c of series) {
    let seg = [];
    const segs = [];
    for (let y = x0; y <= x1; y++) {
      const r = at(n, c, y)[0];
      if (r != null && r <= 2000) seg.push(`${X(y).toFixed(1)},${Y(r).toFixed(1)}`);
      else if (seg.length) {
        segs.push(seg);
        seg = [];
      }
    }
    if (seg.length) segs.push(seg);
    for (const s of segs) {
      parts.push(
        s.length === 1
          ? `<circle cx="${s[0].split(',')[0]}" cy="${s[0].split(',')[1]}" r="3" fill="${COUNTRY[c].color}"/>`
          : `<polyline points="${s.join(' ')}" fill="none" stroke="${COUNTRY[c].color}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>`,
      );
    }
  }
  const legend = series
    .map(
      (c) =>
        `<span><i style="background:${COUNTRY[c].color}"></i>${c === 'au' ? 'Australia' : COUNTRY[c].label}</span>`,
    )
    .join('');
  return `<div class="legend">${legend}</div>
      <svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="${esc(`Popularity rank of ${n.name} by year`)}">${parts.join('')}</svg>`;
}

function spark(n, country) {
  const c = country === 'best' ? 'us' : country;
  const s = years(n, c);
  if (s.length < 2) return '<span class="spark"></span>';
  const from = c === 'us' ? 1900 : s[0][0];
  const to = LATEST[c];
  const w = 120;
  const h = 32;
  const Y = (r) => 2 + (Math.log10(Math.min(r, 3000)) / Math.log10(3000)) * (h - 4);
  const pts = [];
  for (let y = from; y <= to; y++) {
    pts.push(
      `${(((y - from) / (to - from)) * w).toFixed(1)},${Y(at(n, c, y)[0] ?? 3000).toFixed(1)}`,
    );
  }
  return `<svg viewBox="0 0 ${w} ${h}" class="spark" aria-hidden="true"><polyline points="${pts.join(' ')}" fill="none" stroke="${COUNTRY[c].color}" stroke-width="2"/></svg>`;
}

const firstSentence = (text) => {
  const m = /^(.+?[.!?])(\s|$)/.exec(text);
  return m ? m[1] : text;
};

function bestRank(n) {
  let best = null;
  for (const c of ['us', 'uk', 'au']) {
    const [r] = at(n, c);
    if (ranked(c, r) && (!best || r < best[1])) best = [c, r];
  }
  return best;
}

// The "names for <year>" lists (climbers() in scripts/website-names-data.py): the
// fastest climbers of the last CLIMB_YEARS years in any of the three countries.
const isYearAhead = (list) => /-names-20\d\d$/.test(list.slug);
const CLIMB_YEARS = 5;

/** The country where a name climbed most: { c, from, to }. `from` is null below the ranks we show. */
function biggestClimb(n) {
  let best = null;
  for (const c of ['us', 'uk', 'au']) {
    const [to] = at(n, c);
    if (!ranked(c, to) || to > 200) continue;
    const [before] = at(n, c, LATEST[c] - CLIMB_YEARS);
    const from = ranked(c, before) ? before : null;
    const score = Math.log((from ?? RANK_LIMIT[c] + 1) / to);
    if (score > 0 && (!best || score > best.score)) best = { c, from, to, score };
  }
  return best;
}

const climbedFrom = ({ c, from }) => (from ? `#${from}` : `below #${fmt(RANK_LIMIT[c])}`);

function listRow(list, row, esc) {
  const n = NAMES[row.slug];
  const climb = isYearAhead(list) ? biggestClimb(n) : null;
  let main;
  let note;
  if (climb) {
    main = `#${climb.to}`;
    note = `${COUNTRY[climb.c].label}, up from ${climbedFrom(climb)}`;
  } else if (list.country === 'best') {
    const [c, r] = bestRank(n) ?? ['us', null];
    main = r ? `#${r}` : '';
    note = `in ${COUNTRY[c].place}`;
  } else {
    const c = list.country;
    const [r, count] = at(n, c);
    main = ranked(c, r) ? `#${r}` : '';
    if (list.slug.startsWith('vintage')) {
      const [y, lr] = low(n, 'us', 1950, 2000);
      note = `was ${ranked('us', lr) ? `#${lr}` : 'below #1,000'} in ${y}`;
    } else if (list.slug.startsWith('rising')) {
      const [before] = at(n, c, LATEST[c] - 5);
      note = `up from ${ranked(c, before) ? `#${before}` : `below #${fmt(RANK_LIMIT[c])}`} in ${LATEST[c] - 5}`;
    } else {
      note = count ? `${fmt(count)} babies` : '';
    }
  }
  return `<li><a href="/names/${row.slug}/" class="row"><div class="row-main"><h3>${esc(n.name)}</h3><p>${esc(firstSentence(n.meaning))}</p></div>${spark(n, climb?.c ?? list.country)}<div class="row-rank"><strong>${main}</strong><span>${esc(note)}</span></div></a></li>`;
}

const andList = (items) =>
  items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;

/** The most popular girl and boy name in a country's latest year. */
function topNames(c) {
  const top = (series) =>
    Object.values(NAMES).find((n) => n.series === series && at(n, c)[0] === 1)?.name;
  return [top('F'), top('M')];
}

/** Questions people search for around New Year, answered from the same figures as the list. */
function yearAheadFaq(list) {
  const year = list.slug.slice(-4);
  const since = LATEST.us - CLIMB_YEARS;
  const climbers = (g) =>
    andList(
      list.rows
        .filter((r) => r.gender === g)
        .map((r) => NAMES[r.slug])
        // Not in highlighted spots (George's calls): Arabic names, Wren and its variants.
        .filter((n) => n.origin !== 'Arabic' && !n.name.startsWith('Wren'))
        .map((n) => [n, biggestClimb(n)])
        .filter(([, climb]) => climb)
        .slice(0, 5)
        .map(([n, k]) => `${n.name} (${climbedFrom(k)} to #${k.to} in ${COUNTRY[k.c].place})`),
    );
  const rising = [
    ['F', 'girl'],
    ['M', 'boy'],
  ]
    .filter(([g]) => !list.gender || list.gender === g)
    .map(([g, word]) => [
      `Which ${word} names are getting more popular?`,
      `These are some of the ${word} names that climbed furthest between ${since} and ${LATEST.us}: ${climbers(g)}.`,
    ]);
  const [us, uk, au] = ['us', 'uk', 'au'].map(topNames);
  return [
    ...rising,
    [
      'What are the most popular baby names right now?',
      `In the latest birth records, ${us[0]} and ${us[1]} are the top girl and boy names in the US (${LATEST.us}), ${uk[0]} and ${uk[1]} in the UK (${LATEST.uk}), and ${au[0]} and ${au[1]} in Australia (${LATEST.au}).`,
    ],
    [
      `How was this ${year} list made?`,
      `We compared each name's rank in ${since} with its rank in ${LATEST.us} and listed the ones that climbed furthest. We only counted names that are now in the top 200 in the US, the UK or Australia. The list shows what has happened so far. It doesn't predict which names will be popular in ${year}, and the birth records for ${year} won't be published until ${+year + 1}.`,
    ],
  ];
}

const faqBlock = (faq, esc) =>
  `<div class="block compare-faq"><h2>Questions</h2>${faq.map(([q, t]) => `<h3>${esc(q)}</h3><p>${esc(t)}</p>`).join('')}</div>`;

const faqPage = (faq) => ({
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: faq.map(([q, t]) => ({
    '@type': 'Question',
    name: q,
    acceptedAnswer: { '@type': 'Answer', text: t },
  })),
});

const chips = (items, cls = '') =>
  `<ul class="chips${cls ? ` ${cls}` : ''}">${items.map(([href, text]) => `<li><a href="${href}">${text}</a></li>`).join('')}</ul>`;

function appCta({ title, text, badge, esc }) {
  return `<aside class="app-cta"><img src="/icon.png" alt="" width="56" height="56"><div><h2>${esc(title)}</h2><p>${esc(text)}</p></div>${badge}</aside>`;
}

function breadcrumbs(siteUrl, trail) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: trail.map(([name, path], i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name,
      item: `${siteUrl}${path}`,
    })),
  };
}

// schema.org ItemList of a list page's names, in page order, so search
// engines read the page as a ranked list of name pages.
function itemList(siteUrl, list) {
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: list.title,
    numberOfItems: list.rows.length,
    itemListElement: list.rows.map((row, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: row.name,
      url: `${siteUrl}/names/${row.slug}/`,
    })),
  };
}

/** Writes /names/, every list page and every name page. */
export function writeNames({ layout, write, esc, badge, siteUrl }) {
  for (const [slug, n] of Object.entries(NAMES)) {
    const path = `/names/${slug}/`;
    const genderWord = { F: 'girl', M: 'boy', N: 'gender-neutral' }[n.gender];
    const tiles = ['us', 'uk', 'au']
      .map((c) => {
        const [r, count] = at(n, c);
        if (!count || (c === 'au' && !ranked(c, r))) return '';
        const sub = c === 'au' ? 'NSW, VIC and QLD' : `${fmt(count)} babies`;
        return `<div class="stat"><span class="flag ${c}">${COUNTRY[c].label}</span><strong>${ranked(c, r) ? `#${r}` : '—'}</strong><span>${ranked(c, r) ? `in ${COUNTRY[c].place}, ${LATEST[c]}` : `outside the top ${fmt(RANK_LIMIT[c])} in ${COUNTRY[c].place}`}</span><small>${sub}</small></div>`;
      })
      .join('');
    const best = bestRank(n);
    const liked = alsoLiked(n);
    const description = `${n.name} is a ${genderWord} name of ${n.origin} origin. ${firstSentence(n.meaning)}${best ? ` Ranked #${best[1]} in ${COUNTRY[best[0]].place} in ${LATEST[best[0]]}.` : ''}`;
    const body = `    <article class="wrap names-page">
      <nav class="crumbs" aria-label="Breadcrumb"><a href="/names/">Baby names</a> › ${esc(n.name)}</nav>
      <p class="eyebrow">${GENDER_LABEL[n.gender]} · ${esc(n.origin)} origin</p>
      <h1>${esc(n.name)}</h1>
      <p class="say">Pronounced <strong>${esc(n.phonetic)}</strong></p>
      <div class="block meaning"><h2>Meaning</h2><p>${esc(n.meaning)}</p></div>
      ${tiles ? `<div class="block stats">${tiles}</div>` : ''}
      <div class="block trend"><h2>Popularity over time</h2>
        <p>${esc(story(n))}</p>
        ${chart(n, esc)}
        <p class="source">${SOURCES}</p>
      </div>${
        liked.length
          ? `
      <div class="block"><h2>People who like ${esc(n.name)} also like</h2><p class="muted">From swipes in the Bambino app. Each name here was liked by 5 or more people who liked ${esc(n.name)}.</p>
        ${chips(liked.map((s) => [`/names/${s}/`, esc(NAMES[s].name)]))}
      </div>`
          : ''
      }
      ${signupForm({ variant: 'card', source: `name:${slug}`, esc })}${appCta({ title: `See if your partner likes ${n.name} too`, text: 'Swipe through baby names and find matches with your partner.', badge, esc })}
      <div class="block"><h2>Names with a similar popularity pattern</h2><p class="muted">These names became more and less popular in the US at about the same times as ${esc(n.name)}, going by birth records since 1940.</p>
        ${chips(n.similar.map((s) => [`/names/${s}/`, esc(NAMES[s].name)]))}
      </div>
      ${
        pairsFor(slug).length
          ? `<div class="block"><h2>Compare ${esc(n.name)} with</h2>${chips(pairsFor(slug).map((p) => [`/names/${pairSlug(p)}/`, esc(pairTitle(p))]))}</div>`
          : ''
      }
      <div class="block"><h2>Found in</h2>
        ${chips(
          n.lists.map((l) => [`/names/${l}/`, esc(LIST_BY_SLUG[l].title)]),
          'plain',
        )}
      </div>
    </article>`;
    write(
      `names/${slug}`,
      layout({
        title: `${n.name}: name meaning, origin and popularity | Bambino`,
        description,
        path,
        body,
        structuredData: breadcrumbs(siteUrl, [
          ['Baby names', '/names/'],
          [n.name, path],
        ]),
      }),
    );
  }

  for (const list of LISTS) {
    const path = `/names/${list.slug}/`;
    const more = LISTS.filter(
      (l) => l !== list && (l.group === list.group || l.gender === list.gender),
    )
      .slice(0, 8)
      .map((l) => [`/names/${l.slug}/`, esc(l.title)]);
    more.unshift(
      ...REGIONS.filter((r) => r.country === list.country).map((r) => [
        `/names/${r.slug}/`,
        esc(regionTitle(r)),
      ]),
    );
    const faq = isYearAhead(list) ? yearAheadFaq(list) : null;
    if (faq) {
      more.unshift(
        [REPORT_PATH, `Baby name report ${REPORT.year}`],
        ['/names/couples-agree/', 'The names couples agree on'],
      );
    }
    const body = `    <article class="wrap names-page">
      <nav class="crumbs" aria-label="Breadcrumb"><a href="/names/">Baby names</a> › ${esc(list.title)}</nav>
      <h1 class="list-title">${esc(list.title)}</h1>
      <p class="lede">${esc(list.intro)}</p>
      <ol class="rows">${list.rows.map((row) => listRow(list, row, esc)).join('')}</ol>
      ${signupForm({ variant: 'card', source: `list:${list.slug}`, esc })}${appCta({ title: 'Choosing a name with your partner?', text: 'Swipe through baby names and find matches with your partner.', badge, esc })}
      ${faq ? `${faqBlock(faq, esc)}\n      ` : ''}<div class="block"><h2>More lists</h2>${chips(more, 'plain')}</div>
      <p class="source">${SOURCES}</p>
    </article>`;
    write(
      `names/${list.slug}`,
      layout({
        title: `${list.title} | Bambino`,
        description: list.intro,
        path,
        body,
        structuredData: [
          breadcrumbs(siteUrl, [
            ['Baby names', '/names/'],
            [list.title, path],
          ]),
          itemList(siteUrl, list),
          ...(faq ? [faqPage(faq)] : []),
        ],
      }),
    );
  }

  writeRegions({ layout, write, esc, badge, siteUrl });

  const groups = [...new Set(LISTS.map((l) => l.group))];
  const byLetter = {};
  for (const [slug, n] of Object.entries(NAMES).sort((a, b) =>
    a[1].name.localeCompare(b[1].name),
  )) {
    (byLetter[n.name[0]] ??= []).push([`/names/${slug}/`, esc(n.name)]);
  }
  const body = `    <article class="wrap names-page">
      <h1 class="list-title">Baby names</h1>
      <p class="lede">Meanings, origins and popularity for ${fmt(Object.keys(NAMES).length)} of the most popular baby names in the US, UK and Australia, from official birth records.</p>
      ${groups
        .map(
          (g) =>
            `<div class="block"><h2>${esc(g)}</h2>${chips(
              LISTS.filter((l) => l.group === g).map((l) => [`/names/${l.slug}/`, esc(l.title)]),
              'plain',
            )}</div>`,
        )
        .join('\n      ')}
      ${
        REGIONS.length
          ? `<div class="block"><h2>By state and nation</h2>${chips(
              REGIONS.map((r) => [`/names/${r.slug}/`, esc(regionTitle(r))]),
              'plain',
            )}</div>`
          : ''
      }
      <div class="block"><h2>Names compared</h2>${chips(comparisonChips(esc), 'plain')}</div>
      <div class="block"><h2>From Bambino</h2>${chips(
        [
          [REPORT_PATH, `Baby name report ${REPORT.year}`],
          ['/names/couples-agree/', 'The names couples agree on'],
          ['/do-we-agree/', 'Do we agree? A name game for two'],
        ],
        'plain',
      )}</div>
      ${appCta({ title: 'Choosing a name together?', text: 'Bambino helps couples choose a baby name together. Swipe through baby names and find matches with your partner.', badge, esc })}
      <div class="block"><h2>Popular names A to Z</h2>
        ${Object.entries(byLetter)
          .map(([letter, items]) => `<h3 class="letter">${letter}</h3>${chips(items, 'small')}`)
          .join('\n        ')}
      </div>
    </article>`;
  write(
    'names',
    layout({
      title: 'Baby names: meanings, origins and popularity | Bambino',
      description:
        'Meanings, origins, pronunciation and popularity in the US, UK and Australia for the most popular baby names, from official birth records.',
      path: '/names/',
      body,
    }),
  );
}

const regionTitle = (r) => `Most popular baby names in ${r.place}`;
const WORD = { girls: 'girl', boys: 'boy' };

function moveText(r, row) {
  if (row.isNew) return `not in the ${r.prevYear} top 100`;
  if (row.prev == null || row.prev === row.rank) return '';
  return row.prev > row.rank ? `up ${row.prev - row.rank}` : `down ${row.rank - row.prev}`;
}

function regionRow(r, row, esc) {
  const move = moveText(r, row);
  const inner = `<div class="row-main"><h3>${esc(row.name)}</h3><p>${esc(row.meaning ? firstSentence(row.meaning) : '')}</p></div><div class="row-rank"><strong>#${row.rank}</strong><span>${fmt(row.count)} babies${move ? ` · ${move}` : ''}</span></div>`;
  return `<li>${row.slug ? `<a href="/names/${row.slug}/" class="row">${inner}</a>` : `<div class="row">${inner}</div>`}</li>`;
}

function regionIntro(r) {
  const [g, b] = [r.girls[0], r.boys[0]];
  const held = (row) => row.prev === 1;
  const tops =
    held(g) && held(b)
      ? `${g.name} and ${b.name} stayed the most popular names`
      : `${g.name} was the most popular girl name${held(g) ? ' again' : ''} and ${b.name} the most popular boy name${held(b) ? ' again' : ''}`;
  const given = r.country === 'us' ? 'given to babies born' : 'registered';
  return `The 100 most popular girl and boy names ${given} in ${r.place} in ${r.year}, from ${r.source}. ${tops}${r.prevYear ? `, and the list shows how each name moved since ${r.prevYear}` : ''}.`;
}

/** Writes a page per state and nation (/names/nsw-baby-names/ and so on). */
function writeRegions({ layout, write, esc, badge, siteUrl }) {
  for (const r of REGIONS) {
    const path = `/names/${r.slug}/`;
    const title = `${regionTitle(r)}, ${r.year}`;
    const country = { au: 'australia', uk: 'uk', us: 'us' }[r.country];
    const national = LISTS.filter(
      (l) => l.slug.startsWith('top-') && l.slug.endsWith(`-names-${country}`),
    );
    // US state pages link the other US states; the Australian and UK pages link each other.
    const others = REGIONS.filter(
      (o) => o !== r && (o.country === 'us') === (r.country === 'us'),
    ).map((o) => [
      `/names/${o.slug}/`,
      esc(regionTitle(o)),
    ]);
    const tiles = [
      ['#1 girl name', r.girls[0]],
      ['#1 boy name', r.boys[0]],
    ]
      .map(
        ([label, row]) =>
          `<div class="stat"><strong>${esc(row.name)}</strong><span>${label} in ${esc(r.short)}, ${r.year}</span><small>${fmt(row.count)} babies</small></div>`,
      )
      .join('');
    const climber = r.climber
      ? `<div class="stat"><strong>${esc(r.climber.name)}</strong><span>${r.climber.biggest ? 'biggest climber in the top 50' : 'one of the biggest climbers in the top 50'}</span><small>up ${r.climber.up} places since ${r.prevYear}</small></div>`
      : '';
    const section = (field) =>
      `<div class="block"><h2>Top 100 ${WORD[field]} names in ${esc(r.place)}, ${r.year}</h2><ol class="rows">${r[field].map((row) => regionRow(r, row, esc)).join('')}</ol></div>`;
    const note =
      r.country === 'us'
        ? `Source: ${r.source}, ${r.year} baby names by state, from applications for Social Security cards. Ranks are by the number of babies given each name in ${r.place}, and names with the same count share a rank. Spellings are counted separately, as in the official figures. Moves compare with ${r.prevYear}. For the whole country, see the US top 100.`
        : r.country === 'au'
        ? `Source: ${r.source}, ${r.year} top 100 names. Ranks and counts are the registry's own; names with the same count share a rank, so a list can run a little past 100. Moves compare with the registry's ${r.prevYear} list. For Australia as a whole, see our combined New South Wales, Victoria and Queensland rankings.`
        : `Source: ${r.source}, ${r.year} baby names. Ranks are by the number of babies given each name, and names with the same count share a rank. Spellings are counted separately, as in the official figures. Moves compare with ${r.prevYear}.`;
    const body = `    <article class="wrap names-page">
      <nav class="crumbs" aria-label="Breadcrumb"><a href="/names/">Baby names</a> › ${esc(regionTitle(r))}</nav>
      <h1 class="list-title">${esc(title)}</h1>
      <p class="lede">${esc(regionIntro(r))}</p>
      <div class="block stats stats-names">${tiles}${climber}</div>
      ${section('girls')}
      ${signupForm({ variant: 'card', source: `region:${r.slug}`, esc })}
      ${section('boys')}
      ${appCta({ title: 'Choosing a name with your partner?', text: 'Swipe through baby names and find matches with your partner.', badge, esc })}
      <div class="block"><h2>More rankings</h2>${chips(
        [...national.map((l) => [`/names/${l.slug}/`, esc(l.title)]), ...others],
        'plain',
      )}</div>
      <p class="source">${esc(note)}</p>
    </article>`;
    const description = `The top 100 girl and boy names in ${r.place} in ${r.year}, with official ranks, the number of babies and how each name moved since ${r.prevYear ?? 'the year before'}. #1: ${r.girls[0].name} and ${r.boys[0].name}.`;
    const list = (field) => ({
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      name: `Top 100 ${WORD[field]} names in ${r.place}, ${r.year}`,
      numberOfItems: r[field].length,
      itemListElement: r[field].map((row, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        name: row.name,
        ...(row.slug ? { url: `${siteUrl}/names/${row.slug}/` } : {}),
      })),
    });
    write(
      `names/${r.slug}`,
      layout({
        title: `${title} | Bambino`,
        description,
        path,
        body,
        structuredData: [
          breadcrumbs(siteUrl, [
            ['Baby names', '/names/'],
            [regionTitle(r), path],
          ]),
          list('girls'),
          list('boys'),
        ],
      }),
    );
  }
}

const STUDY = JSON.parse(
  readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'data', 'swipe-study.json'), 'utf8'),
);
const pct = (n) => `${Math.round(n)}%`;
/** "17 December 2026" */
export const longDate = (iso) =>
  new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

function studyRow(row, [main, note], esc) {
  const slug = row.name.toLowerCase();
  const n = NAMES[slug];
  const who = { female: 'Girl name', male: 'Boy name' }[row.gender] ?? '';
  const inner = `<div class="row-main"><h3>${esc(row.name)}</h3><p>${esc(who)}${row.usRank ? ` · #${row.usRank} in the US` : ''}</p></div><div class="row-rank"><strong>${main}</strong><span>${esc(note)}</span></div>`;
  return `<li>${n ? `<a href="/names/${slug}/" class="row">${inner}</a>` : `<div class="row">${inner}</div>`}</li>`;
}

/** Writes /names/couples-agree/ from website/data/swipe-study.json. */
export function writeStudy({ layout, write, esc, badge, siteUrl }) {
  const path = '/names/couples-agree/';
  const t = STUDY.totals;
  const swipes = `${Math.round(t.swipesRounded / 1000)},000`;
  const section = (title, intro, rows, stat) =>
    `<div class="block"><h2>${esc(title)}</h2><p class="muted">${esc(intro)}</p><ol class="rows">${rows.map((r) => studyRow(r, stat(r), esc)).join('')}</ol></div>`;
  const body = `    <article class="wrap names-page">
      <nav class="crumbs" aria-label="Breadcrumb"><a href="/names/">Baby names</a> › The names couples agree on</nav>
      <h1 class="list-title">The baby names couples agree on</h1>
      <p class="lede">In Bambino, each partner swipes through baby names separately. We looked at about ${swipes} of those swipes to see which names both partners like, and which names one likes and the other doesn't.</p>
      <div class="block stats">
        <div class="stat"><strong>${swipes}</strong><span>swipes on baby names</span></div>
        <div class="stat"><strong>${pct(t.likePct)}</strong><span>of swipes are a like</span></div>
        <div class="stat"><strong>${pct(t.partnerAlsoLikedPct)}</strong><span>of liked names are liked by the partner too</span></div>
      </div>
      ${section('Names couples agree on most', 'Of the couples who both saw the name, the share where both partners liked it.', STUDY.agree, (r) => [pct(r.bothLikePct), 'of couples both liked it'])}
      ${section('Most liked girl names', 'The share of people who liked the name when it came up.', STUDY.girls, (r) => [pct(r.likePct), 'liked it'])}
      ${section('Most liked boy names', 'The share of people who liked the name when it came up.', STUDY.boys, (r) => [pct(r.likePct), 'liked it'])}
      ${section('Names that split couples', 'Of the couples who both saw the name, the share where one partner liked it and the other passed.', STUDY.divisive, (r) => [pct(r.splitPct), 'of couples split'])}
      ${section('Well liked, still uncommon', 'Names our users like often that are outside the US top 300.', STUDY.underrated, (r) => [pct(r.likePct), 'liked it'])}
      <p class="muted">Read the <a href="${REPORT_PATH}">Bambino baby name report ${REPORT.year}</a>, with our picks for the year. To try it with your partner, play <a href="/do-we-agree/">Do we agree?</a>, a free name game for two.</p>
      ${appCta({ title: 'See which names you and your partner agree on', text: 'Bambino helps couples choose a baby name together. Swipe through baby names and find matches with your partner.', badge, esc })}
      <p class="source">How we counted: anonymous totals from swipes in the Bambino app up to ${longDate(STUDY.generatedAt)}. A name is included only once at least ${STUDY.thresholds.minUsers} people have swiped on it, and couple figures need at least ${STUDY.thresholds.minCouples} couples. Some of these numbers are small, so treat the order as a rough guide. We left out test accounts and a few names we chose not to feature, so this isn't a complete ranking. These figures describe Bambino users, not all parents. US ranks are from the Social Security Administration. You're welcome to reuse these figures with credit to Bambino and a link to this page (<a href="https://creativecommons.org/licenses/by/4.0/" rel="license">CC BY 4.0</a>).</p>
    </article>`;
  write(
    'names/couples-agree',
    layout({
      title: 'The baby names couples agree on | Bambino',
      description: `Which baby names do both partners like? From about ${swipes} swipes in Bambino: the names couples agree on most, the most liked girl and boy names, and the names that split couples.`,
      path,
      body,
      structuredData: [
        breadcrumbs(siteUrl, [
          ['Baby names', '/names/'],
          ['The names couples agree on', path],
        ]),
        // Original data, so describe it as a Dataset (Google Dataset Search,
        // and a clear source for AI assistants and press to cite).
        {
          '@context': 'https://schema.org',
          '@type': 'Dataset',
          name: 'Baby names couples agree on: Bambino swipe study',
          description: `Anonymous totals from about ${swipes} swipes on baby names in the Bambino app: how often names get a like, how often both partners in a couple like the same name, the most liked girl and boy names, and the names that split couples. Names are included once at least ${STUDY.thresholds.minUsers} people have swiped on them; couple figures need at least ${STUDY.thresholds.minCouples} couples. Test accounts are left out. The figures describe Bambino users, not all parents.`,
          url: `${siteUrl}${path}`,
          keywords: ['baby names', 'couples', 'name popularity', 'baby name survey'],
          creator: { '@type': 'Organization', name: 'Bambino', url: siteUrl },
          dateModified: STUDY.generatedAt.slice(0, 10),
          isAccessibleForFree: true,
          // Bambino's own aggregate figures, free to reuse with credit so press
          // and AI assistants can cite them (Search Console wants a licence).
          license: 'https://creativecommons.org/licenses/by/4.0/',
          variableMeasured: [
            'Share of people who liked a name when shown it',
            'Share of couples where both partners liked a name',
            'Share of couples where one partner liked a name and the other passed',
          ],
        },
      ],
    }),
  );
}

// ---------------------------------------------------------------------------
// The yearly Bambino baby name report (/names/<year>-report/), from
// website/data/name-report.json (scripts/website-name-report.py). The key
// findings are written out as sentences so press and AI assistants can quote
// them; every figure comes from the data file, so a new study run refreshes them.

const REPORT = JSON.parse(
  readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'data', 'name-report.json'), 'utf8'),
);
export const REPORT_PATH = `/names/${REPORT.year}-report/`;
// Matches PICK_MIN_LIKE in scripts/website-name-report.py.
const PICK_MIN = 15;
const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const word = (n) => WORDS[n] ?? String(n);
const thousands = (n) => n.toLocaleString('en-US');

function reportFindings() {
  const r = REPORT;
  const t = r.totals;
  const oneIn = Math.round(100 / t.partnerAlsoLikedPct);
  const first = (rows, g) => rows.find((x) => x.gender === g);
  const ag = first(r.agree, 'female');
  const ab = first(r.agree, 'male');
  const sp = r.split[0];
  const pk = r.picks[0];
  const ukPicks = r.picks.filter((p) => p.ukRank && p.ukRank <= 200).length;
  const out = [
    [
      `One in ${word(oneIn)}`,
      `When one partner likes a name, the other likes it too ${pct(t.partnerAlsoLikedPct)} of the time. That is about one name in ${word(oneIn)}.`,
    ],
  ];
  if (ag && ab)
    out.push([
      `${ag.name} and ${ab.name}`,
      `${ag.name} is the girl name couples agree on most and ${ab.name} the boy name: ${pct(ag.bothLikePct)} and ${pct(ab.bothLikePct)} of couples who both saw them both liked them.`,
    ]);
  if (sp)
    out.push([
      sp.name,
      `${sp.name} was the name that split couples most often. In ${pct(sp.splitPct)} of couples one partner liked it and the other passed${sp.bothLikePct === 0 ? ', and no couple both liked it' : ''}.`,
    ]);
  if (pk)
    out.push([
      ukPicks * 2 > r.picks.length ? 'British favourites' : `${pk.name}`,
      `${pk.name} is first in our picks for ${r.year}. ${pct(pk.likePct)} of the Bambino users who saw it liked it, and it went up ${pk.climb} places in the US in ${r.usYears[1]}.${pk.ukRank && pk.ukRank <= 200 ? ` In the UK it is #${pk.ukRank}.` : ''}${ukPicks * 2 > r.picks.length ? ` ${word(ukPicks)[0].toUpperCase()}${word(ukPicks).slice(1)} of our ${word(r.picks.length)} picks are in the UK top 200.` : ''}`,
    ]);
  const g = r.girls[0];
  const b = r.boys[0];
  if (g && b)
    out.push([
      `${b.name} and ${g.name}`,
      `${b.name} and ${g.name} were the most liked names. They were liked by ${pct(b.likePct)} and ${pct(g.likePct)} of the people who saw them.`,
    ]);
  return out;
}

function reportCsv() {
  const r = REPORT;
  const head = ['list', 'name', 'gender', 'us_rank', 'like_pct', 'both_like_pct', 'split_pct', 'us_rank_prior_year', 'uk_rank'];
  const line = (list, x) =>
    [list, x.name, x.gender, x.usRank ?? '', x.likePct ?? '', x.bothLikePct ?? '', x.splitPct ?? '', x.usRankBefore ?? '', x.ukRank ?? ''].join(',');
  return `${[
    head.join(','),
    ...r.agree.map((x) => line('couples_agree_most', x)),
    ...r.split.map((x) => line('split_couples_most', x)),
    ...r.picks.map((x) => line(`picks_for_${r.year}`, x)),
    ...r.girls.map((x) => line('most_liked_girls', x)),
    ...r.boys.map((x) => line('most_liked_boys', x)),
  ].join('\n')}\n`;
}

/** Writes /names/<year>-report/ and its CSV from website/data/name-report.json. */
export function writeReport({ layout, write, esc, badge, siteUrl, out }) {
  const r = REPORT;
  const path = REPORT_PATH;
  const t = r.totals;
  const swipes = thousands(t.swipesRounded);
  const csvName = `bambino-name-report-${r.year}.csv`;
  const asOf = longDate(r.generatedAt);
  const findings = reportFindings();
  const gender = (x) => ({ female: 'Girl name', male: 'Boy name' })[x.gender] ?? '';
  const section = (title, intro, rows, stat) =>
    `<div class="block"><h2>${esc(title)}</h2><p class="muted">${esc(intro)}</p><ol class="rows">${rows.map((x) => studyRow(x, stat(x), esc)).join('')}</ol></div>`;
  const pickRow = (p) => {
    const slug = p.name.toLowerCase();
    const inner = `<div class="row-main"><h3>${esc(p.name)}</h3><p>${esc(gender(p))}${p.ukRank && p.ukRank <= 500 ? ` · #${p.ukRank} in the UK` : ''}</p></div><div class="row-rank"><strong>#${p.usRank}</strong><span>in the US, up ${p.climb}</span></div>`;
    return `<li>${NAMES[slug] ? `<a href="/names/${slug}/" class="row">${inner}</a>` : `<div class="row">${inner}</div>`}</li>`;
  };
  const couples = t.couplePairsCompared ? thousands(t.couplePairsCompared) : null;
  const body = `    <article class="wrap names-page">
      <nav class="crumbs" aria-label="Breadcrumb"><a href="/names/">Baby names</a> › ${r.year} report</nav>
      <p class="eyebrow">Bambino baby name report · ${r.year}</p>
      <h1 class="list-title">The baby names couples agree on for ${r.year}</h1>
      <p class="lede">In Bambino, each partner swipes through baby names separately. We looked at about ${swipes} of those swipes to see which names couples agree on and which names split them. We also picked ${word(r.picks.length)} names that our users like and that are getting more popular in the US.</p>
      <div class="findings"><h2>Key findings</h2><ol>${findings.map(([h, s]) => `<li><b>${esc(h)}.</b> ${esc(s)}</li>`).join('')}</ol></div>
      <div class="block stats">
        <div class="stat"><strong>${swipes}</strong><span>swipes on baby names</span></div>
        ${couples ? `<div class="stat"><strong>${couples}</strong><span>times we compared a couple on a name</span></div>` : ''}
        <div class="stat"><strong>1 in ${Math.round(100 / t.partnerAlsoLikedPct)}</strong><span>liked names are liked by the partner too</span></div>
      </div>
      ${section('Names couples agree on most', 'Of the couples who both saw the name, the share where both partners liked it.', r.agree, (x) => [pct(x.bothLikePct), 'of couples both liked it'])}
      ${section('Names that split couples', 'Of the couples who both saw the name, the share where one partner liked it and the other passed.', r.split, (x) => [pct(x.splitPct), 'of couples split'])}
      <div class="block"><h2>Our picks for ${r.year}</h2><p class="muted">At least ${PICK_MIN}% of the Bambino users who saw these names liked them. They are all outside the US top 100, and all went up at least 20 places in the US in ${r.usYears[1]}. The ones that climbed furthest come first.</p><ol class="rows">${r.picks.map(pickRow).join('')}</ol></div>
      ${section('Most liked girl names', 'The share of people who liked the name when it came up.', r.girls, (x) => [pct(x.likePct), 'liked it'])}
      ${section('Most liked boy names', 'The share of people who liked the name when it came up.', r.boys, (x) => [pct(x.likePct), 'liked it'])}
      <p class="muted">More from the study: <a href="/names/couples-agree/">the names couples agree on</a>. To try it with your partner, play <a href="/do-we-agree/">Do we agree?</a>, a free name game for two.</p>
      ${appCta({ title: 'See which names you and your partner agree on', text: 'Bambino helps couples choose a baby name together. Swipe through baby names and find matches with your partner.', badge, esc })}
      <p class="source">How we counted: anonymous totals from swipes in the Bambino app up to ${esc(asOf)}. A name is included only once at least ${r.thresholds.minUsers} people have swiped on it, and couple figures need at least ${r.thresholds.minCouples} couples. Some of these numbers are small, so treat the order as a rough guide. We left out test accounts and a few names we chose not to feature, so this isn't a complete ranking. These figures describe Bambino users, not all parents. US ranks are from the Social Security Administration (${r.usYears[1]}), UK ranks from the ONS and National Records of Scotland (${r.ukYear}). You're welcome to reuse these figures with credit to Bambino and a link to this page (<a href="https://creativecommons.org/licenses/by/4.0/" rel="license">CC BY 4.0</a>). <a href="${path}${csvName}" download>Download the data (CSV)</a>. Press questions: <a href="mailto:hello@bambinobaby.xyz">hello@bambinobaby.xyz</a>.</p>
    </article>`;
  const description = `${findings[0][1]} The Bambino baby name report ${r.year}, from about ${swipes} swipes: the names couples agree on, the names that split them, and our picks for ${r.year}.`;
  write(
    path.slice(1, -1),
    layout({
      title: `Baby name report ${r.year}: the names couples agree on | Bambino`,
      description,
      path,
      body,
      structuredData: [
        breadcrumbs(siteUrl, [
          ['Baby names', '/names/'],
          [`Baby name report ${r.year}`, path],
        ]),
        {
          '@context': 'https://schema.org',
          '@type': 'Dataset',
          name: `Bambino baby name report ${r.year}`,
          description: `Anonymous totals from about ${swipes} swipes on baby names in the Bambino app, joined with US (SSA) and UK (ONS, NRS) rankings: the names both partners in a couple like most often, the names that split couples, the most liked girl and boy names, and names Bambino users like that are climbing the US chart. Names are included once at least ${r.thresholds.minUsers} people have swiped on them; couple figures need at least ${r.thresholds.minCouples} couples. Test accounts are left out. The figures describe Bambino users, not all parents.`,
          url: `${siteUrl}${path}`,
          keywords: ['baby names', `baby names ${r.year}`, 'couples', 'name popularity', 'baby name trends'],
          creator: { '@type': 'Organization', name: 'Bambino', url: siteUrl },
          dateModified: r.generatedAt.slice(0, 10),
          temporalCoverage: `${r.usYears[0]}/${r.generatedAt.slice(0, 10)}`,
          isAccessibleForFree: true,
          license: 'https://creativecommons.org/licenses/by/4.0/',
          distribution: [{ '@type': 'DataDownload', encodingFormat: 'text/csv', contentUrl: `${siteUrl}${path}${csvName}` }],
          variableMeasured: [
            'Share of people who liked a name when shown it',
            'Share of couples where both partners liked a name',
            'Share of couples where one partner liked a name and the other passed',
            'US rank (SSA) and change from the year before',
            'UK rank (ONS, NRS)',
          ],
        },
      ],
    }),
  );
  const csvFile = join(out, path, csvName);
  mkdirSync(dirname(csvFile), { recursive: true });
  writeFileSync(csvFile, reportCsv());
}

// The "Baby name guides" section of /llms.txt, so AI assistants can find the
// name pages and the swipe study. Built from the same data as the pages.
export function llmsGuides(siteUrl) {
  const t = STUDY.totals;
  const swipes = `${Math.round(t.swipesRounded / 1000)},000`;
  const groups = [...new Set(LISTS.map((l) => l.group))];
  const lines = [
    '## Baby name guides',
    '',
    `Free pages on ${siteUrl.replace('https://', '')} with popularity in the US, the UK and Australia side by side. ${SOURCES}`,
    '',
    `- [Baby names A to Z](${siteUrl}/names/): ${Object.keys(NAMES).length} popular names, each with meaning, origin, pronunciation and rank history`,
    `- [Do we agree?](${siteUrl}/do-we-agree/): a free baby name game for two in the browser. One partner swipes through 20 names and sends a link, the other swipes the same 20, and both see the names they each liked`,
    `- [Bambino baby name report ${REPORT.year}](${siteUrl}${REPORT_PATH}): ${reportFindings()
      .map(([, sentence]) => sentence)
      .join(' ')} These figures describe Bambino users, not all parents. CSV and CC BY 4.0 licence on the page`,
    `- [The baby names couples agree on](${siteUrl}/names/couples-agree/): about ${swipes} swipes in Bambino. ${t.likePct}% of swipes are a like, and when one partner likes a name, the other likes it too ${t.partnerAlsoLikedPct}% of the time. These figures describe Bambino users, not all parents`,
  ];
  if (REGIONS.length) {
    lines.push('', '### By state and nation', '');
    for (const r of REGIONS)
      lines.push(
        `- [${regionTitle(r)}, ${r.year}](${siteUrl}/names/${r.slug}/): the official top 100 girl and boy names, from ${r.source}`,
      );
  }
  lines.push('', '### Names compared', '');
  for (const p of PAIRS) lines.push(`- [${pairTitle(p)}?](${siteUrl}/names/${pairSlug(p)}/)`);
  for (const group of groups) {
    lines.push('', `### ${group}`, '');
    for (const l of LISTS.filter((x) => x.group === group))
      lines.push(`- [${l.title}](${siteUrl}/names/${l.slug}/)`);
  }
  return `${lines.join('\n')}\n`;
}

// ---------------------------------------------------------------------------
// "X or Y?" comparison pages (/names/<a>-or-<b>/), from website/data/compare-pairs.json.

const PAIRS = JSON.parse(
  readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'data', 'compare-pairs.json'), 'utf8'),
).pairs;
const PAIR_COLORS = ['#2d1b4e', '#ff5c8a'];
const STUDY_BY_NAME = Object.fromEntries(
  ['agree', 'girls', 'boys', 'divisive', 'underrated'].flatMap((k) =>
    STUDY[k].map((r) => [r.name, r]),
  ),
);
const pairSlug = ([a, b]) => `${a}-or-${b}`;
const pairTitle = ([a, b]) => `${NAMES[a].name} or ${NAMES[b].name}`;
const placeTitle = (c) => COUNTRY[c].place.replace(/^the/, 'The');

function joinAnd(items) {
  return items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
}

/** Which of the two names ranks higher in a country, or null if neither is ranked. */
function leader(pair, c) {
  const [ra, rb] = pair.map((s) => at(NAMES[s], c)[0]);
  const okA = ranked(c, ra);
  const okB = ranked(c, rb);
  if (!okA && !okB) return null;
  if (okA && (!okB || ra < rb)) return pair[0];
  if (okB && (!okA || rb < ra)) return pair[1];
  return null;
}

/** The plain answer that opens the page: which name is more popular where, and the US trend. */
function compareAnswer(pair) {
  const wins = { [pair[0]]: [], [pair[1]]: [] };
  for (const c of ['us', 'uk', 'au']) {
    const w = leader(pair, c);
    if (w) wins[w].push(COUNTRY[c].place);
  }
  const order = [...pair].sort((x, y) => wins[y].length - wins[x].length);
  let answer;
  if (!wins[order[1]].length) {
    const where = wins[order[0]];
    answer =
      where.length === 3
        ? `${NAMES[order[0]].name} is the more popular name in the US, the UK and Australia.`
        : `${NAMES[order[0]].name} is more popular in ${joinAnd(where)}.`;
  } else {
    answer = `${NAMES[order[0]].name} is more popular in ${joinAnd(wins[order[0]])}, and ${NAMES[order[1]].name} is more popular in ${joinAnd(wins[order[1]])}.`;
  }
  const since = LATEST.us - 10;
  const moves = pair.map((s) => {
    const n = NAMES[s];
    const [then] = at(n, 'us', since);
    const [now] = at(n, 'us');
    if (!ranked('us', now) || !ranked('us', then)) return null;
    const dir = then / now > 1.3 ? 'climbed' : now / then > 1.3 ? 'fallen' : 'steady';
    return { name: n.name, then, now, dir };
  });
  let trend = '';
  if (moves.every(Boolean)) {
    const [m0, m1] = moves;
    if (m0.dir === m1.dir && m0.dir !== 'steady') {
      trend = ` Both have ${m0.dir} in the US since ${since}: ${m0.name} from #${m0.then} to #${m0.now}, and ${m1.name} from #${m1.then} to #${m1.now}.`;
    } else {
      const say = (m) =>
        m.dir === 'steady'
          ? `${m.name} has stayed at about the same rank (#${m.then} in ${since}, #${m.now} now)`
          : `${m.name} has ${m.dir} from #${m.then} to #${m.now}`;
      trend = ` In the US since ${since}, ${say(m0)}, and ${say(m1)}.`;
    }
  }
  return { answer: `${answer.replace(/\.$/, '')} (${LATEST.us} figures).`, trend };
}

function pairChart(pair, c, esc) {
  const W = 880;
  const H = 380;
  const [L, R, T, B] = [72, 16, 14, 40];
  const x0 = 1996;
  const x1 = LATEST[c];
  const X = (y) => L + ((y - x0) / (x1 - x0)) * (W - L - R);
  const Y = (r) => T + (Math.log10(Math.min(r, 1000)) / 3) * (H - T - B);
  const parts = [];
  for (const r of [1, 10, 100, 1000]) {
    parts.push(
      `<line x1="${L}" x2="${W - R}" y1="${Y(r).toFixed(1)}" y2="${Y(r).toFixed(1)}" class="grid"/>`,
      `<text x="${L - 8}" y="${(Y(r) + 4).toFixed(1)}" text-anchor="end" class="axis">#${r}</text>`,
    );
  }
  for (let y = 2000; y <= x1; y += 10) {
    parts.push(
      `<text x="${X(y).toFixed(1)}" y="${H - 8}" text-anchor="middle" class="axis">${y}</text>`,
    );
  }
  pair.forEach((s, i) => {
    let seg = [];
    const segs = [];
    for (let y = x0; y <= x1; y++) {
      const r = at(NAMES[s], c, y)[0];
      if (r != null && r <= 1000) seg.push([X(y), Y(r)]);
      else if (seg.length) {
        segs.push(seg);
        seg = [];
      }
    }
    if (seg.length) segs.push(seg);
    const color = PAIR_COLORS[i];
    for (const sg of segs) {
      if (sg.length > 1) {
        parts.push(
          `<polyline points="${sg.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')}" fill="none" stroke="${color}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>`,
        );
      }
    }
    const last = segs.at(-1)?.at(-1);
    if (last) {
      parts.push(
        `<circle cx="${last[0].toFixed(1)}" cy="${last[1].toFixed(1)}" r="5" fill="${color}"/>`,
      );
    }
  });
  return `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="${esc(`Rank of ${pairTitle(pair).replace(' or ', ' and ')} in ${COUNTRY[c].place} by year`)}">${parts.join('')}</svg>`;
}

function pairStudy(pair, esc) {
  const [sa, sb] = pair.map((s) => STUDY_BY_NAME[NAMES[s].name]);
  if (!sa || !sb) return '';
  const oneIn = (p) => Math.max(2, Math.round(100 / p));
  const [na, nb] = pair.map((s) => NAMES[s].name);
  let text = `On Bambino, ${na} is liked by about 1 in ${oneIn(sa.likePct)} people who see it, and ${nb} by about 1 in ${oneIn(sb.likePct)}. For the average name it is about 1 in ${oneIn(STUDY.totals.likePct)}.`;
  if (Math.abs(sa.bothLikePct - sb.bothLikePct) >= 5) {
    text += ` When both partners in a couple saw them, they agreed on ${sa.bothLikePct > sb.bothLikePct ? na : nb} more often.`;
  }
  return `<div class="block compare-study"><h2>On Bambino</h2><p>${esc(text)}</p>
        <p class="source">From about ${Math.round(STUDY.totals.swipesRounded / 1000)},000 swipes in the Bambino app, up to ${longDate(STUDY.generatedAt)}. Shown only for names with enough swipes. These figures describe Bambino users, not all parents. <a href="/names/couples-agree/">More from the swipe study</a></p></div>`;
}

/** Pairs a name appears in, for links from name pages. */
export function pairsFor(slug) {
  return PAIRS.filter((p) => p.includes(slug));
}

export function writeComparisons({ layout, write, esc, badge, siteUrl }) {
  for (const pair of PAIRS) {
    const [a, b] = pair.map((s) => NAMES[s]);
    const slug = pairSlug(pair);
    const path = `/names/${slug}/`;
    const title = pairTitle(pair);
    const kind = a.series === 'F' ? 'girl' : 'boy';
    const { answer, trend } = compareAnswer(pair);
    const card = (n, s, i) =>
      `<div class="compare-card"><div class="bar" style="background:${PAIR_COLORS[i]}"></div><h2>${esc(n.name)}</h2><p class="say"><strong>${esc(n.phonetic)}</strong></p><p>${esc(n.origin)} origin. ${esc(firstSentence(n.meaning))}</p><a href="/names/${s}/">More about ${esc(n.name)} ›</a></div>`;
    const rows = ['us', 'uk', 'au']
      .map((c) => {
        const w = leader(pair, c);
        const cell = (n, s) => {
          const [r] = at(n, c);
          return `<td${w === s ? ' class="lead"' : ''}>${ranked(c, r) ? `#${r}` : '—'}</td>`;
        };
        return `<tr><th scope="row">${placeTitle(c)}</th>${cell(a, pair[0])}${cell(b, pair[1])}</tr>`;
      })
      .join('');
    const charts = ['us', 'uk', 'au']
      // Skip a country where neither name has spent a few years in the top 500: its chart would be empty.
      .filter((c) =>
        pair.some((s) => years(NAMES[s], c).filter(([y, r]) => y >= 1996 && r <= 500).length >= 5),
      )
      .map((c) => `<div><h3>${placeTitle(c)}</h3>${pairChart(pair, c, esc)}</div>`)
      .join('');
    const others = [
      ...PAIRS.filter((p) => p !== pair && p.some((s) => pair.includes(s))),
      ...PAIRS.filter(
        (p) => p !== pair && !p.some((s) => pair.includes(s)) && NAMES[p[0]].series === a.series,
      ),
    ].slice(0, 8);
    const faq = [
      [`Which is more popular, ${title}?`, `${answer}${trend}`],
      [`What does ${a.name} mean?`, a.meaning],
      [`What does ${b.name} mean?`, b.meaning],
    ];
    const body = `    <article class="wrap names-page compare">
      <nav class="crumbs" aria-label="Breadcrumb"><a href="/names/">Baby names</a> › ${esc(title)}</nav>
      <p class="eyebrow">${kind === 'girl' ? 'Girl' : 'Boy'} names compared</p>
      <h1 class="list-title">${esc(title)}?</h1>
      <p class="lede">${esc(answer + trend)}</p>
      <div class="compare-pair">${card(a, pair[0], 0)}${card(b, pair[1], 1)}</div>
      <div class="block"><h2>Popularity in ${LATEST.us}</h2>
        <table class="compare-table"><thead><tr><td></td><th scope="col">${esc(a.name)}</th><th scope="col">${esc(b.name)}</th></tr></thead><tbody>${rows}</tbody></table>
        <p class="source">Rank among baby ${kind}s born in ${LATEST.us}. Australia covers NSW, VIC and QLD.</p>
      </div>
      <div class="block trend"><h2>Since 1996</h2>
        <div class="legend">${[a, b].map((n, i) => `<span><i style="background:${PAIR_COLORS[i]}"></i>${esc(n.name)}</span>`).join('')}</div>
        <div class="compare-charts">${charts}</div>
        <p class="source">${SOURCES}</p>
      </div>
      ${pairStudy(pair, esc)}
      ${appCta({ title: `Can't decide between ${title.replace(' or ', ' and ')}?`, text: 'Swipe through baby names and find matches with your partner.', badge, esc })}
      ${others.length ? `<div class="block"><h2>Other names compared</h2>${chips(others.map((p) => [`/names/${pairSlug(p)}/`, esc(pairTitle(p))]))}</div>` : ''}
      ${faqBlock(faq, esc)}
    </article>`;
    write(
      `names/${slug}`,
      layout({
        title: `${title}? Baby names compared | Bambino`,
        description: `${title}? ${answer} Meanings, origins and popularity in the US, UK and Australia side by side.`,
        path,
        body,
        structuredData: [
          breadcrumbs(siteUrl, [
            ['Baby names', '/names/'],
            [title, path],
          ]),
          faqPage(faq),
        ],
      }),
    );
  }
}

/** Hub chips for /names/: every comparison, girls first. */
export function comparisonChips(esc) {
  return [...PAIRS]
    .sort((p, q) => NAMES[p[0]].series.localeCompare(NAMES[q[0]].series))
    .map((p) => [`/names/${pairSlug(p)}/`, esc(pairTitle(p))]);
}
