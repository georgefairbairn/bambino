/**
 * The /names/ section of bambinobaby.xyz: a page per name, data-driven lists
 * and a hub. The data comes from website/data/names.json, which
 * scripts/website-names-data.py builds from the app's name and popularity data.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const DATA = JSON.parse(
  readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'data', 'names.json'), 'utf8'),
);
const { latest: LATEST, rankLimit: RANK_LIMIT, names: NAMES, lists: LISTS } = DATA;
const LIST_BY_SLUG = Object.fromEntries(LISTS.map((l) => [l.slug, l]));

const COUNTRY = {
  us: { label: 'US', place: 'the US', css: 'us', color: '#059669' },
  uk: { label: 'UK', place: 'the UK', css: 'uk', color: '#a78bfa' },
  au: { label: 'AU', place: 'Australia', css: 'au', color: '#ff5c8a' },
};
const SOURCES =
  'Sources: US Social Security Administration; Office for National Statistics and National Records of Scotland; New South Wales, Victoria and Queensland birth registries.';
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
    if (py >= LATEST.us - 1) {
      out.push(
        `${name} is more popular in the US now than at any time since records began in 1880. It ranked #${usRank} in ${LATEST.us}, with ${fmt(usCount)} babies given the name.`,
      );
    } else {
      out.push(
        `In the US, ${name} was most popular in ${py}, when it ranked #${pr}. In ${LATEST.us} it was ${rankText('us', usRank)}, with ${fmt(usCount)} babies given the name.`,
      );
    }
    if (py < LATEST.us - 1 && ranked('us', usRank)) {
      const ratio = (then ?? 5000) / usRank;
      if (ratio > 1.5) out.push(`It has climbed from ${rankText('us', then)} in ${since}.`);
      else if (ratio < 0.67) out.push(`It has fallen from #${then} in ${since}.`);
      else out.push(`It has held fairly steady over the last ten years.`);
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

function listRow(list, row, esc) {
  const n = NAMES[row.slug];
  let main;
  let note;
  if (list.country === 'best') {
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
      note = `up from ${ranked(c, before) ? `#${before}` : 'below #1,000'} in ${LATEST[c] - 5}`;
    } else {
      note = count ? `${fmt(count)} babies` : '';
    }
  }
  return `<li><a href="/names/${row.slug}/" class="row"><div class="row-main"><h3>${esc(n.name)}</h3><p>${esc(firstSentence(n.meaning))}</p></div>${spark(n, list.country)}<div class="row-rank"><strong>${main}</strong><span>${esc(note)}</span></div></a></li>`;
}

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
      </div>
      ${appCta({ title: `Like ${n.name}? See if your partner does too.`, text: `Swipe through names like ${n.name} in your own time. When you and your partner both like a name, it's a match.`, badge, esc })}
      <div class="block"><h2>Names with a similar story</h2><p class="muted">Names whose popularity has followed the same path as ${esc(n.name)}.</p>
        ${chips(n.similar.map((s) => [`/names/${s}/`, esc(NAMES[s].name)]))}
      </div>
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
    const body = `    <article class="wrap names-page">
      <nav class="crumbs" aria-label="Breadcrumb"><a href="/names/">Baby names</a> › ${esc(list.title)}</nav>
      <h1 class="list-title">${esc(list.title)}</h1>
      <p class="lede">${esc(list.intro)}</p>
      <ol class="rows">${list.rows.map((row) => listRow(list, row, esc)).join('')}</ol>
      ${appCta({ title: 'Shortlisting with a partner?', text: "Swipe through thousands of names in your own time. When you and your partner both like a name, it's a match.", badge, esc })}
      <div class="block"><h2>More lists</h2>${chips(more, 'plain')}</div>
      <p class="source">${SOURCES}</p>
    </article>`;
    write(
      `names/${list.slug}`,
      layout({
        title: `${list.title} | Bambino`,
        description: list.intro,
        path,
        body,
        structuredData: breadcrumbs(siteUrl, [
          ['Baby names', '/names/'],
          [list.title, path],
        ]),
      }),
    );
  }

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
      ${appCta({ title: 'Choosing a name together?', text: "Bambino helps couples choose a baby name together. Swipe through thousands of names in your own time. When you and your partner both like a name, it's a match.", badge, esc })}
      <div class="block"><h2>All names A to Z</h2>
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
