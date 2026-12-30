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
  us: { label: 'US', name: 'US', place: 'the US', css: 'us' },
  uk: { label: 'UK', name: 'UK', place: 'the UK', css: 'uk' },
  au: { label: 'AU', name: 'Australia', place: 'Australia', css: 'au' },
};
const COUNTRIES = Object.keys(COUNTRY);
const SOURCE = {
  us: ['US Social Security Administration', ''],
  uk: [
    'Office for National Statistics and National Records of Scotland',
    ' UK figures cover England, Wales and Scotland.',
  ],
  au: [
    'New South Wales, Victoria and Queensland birth registries',
    ' Australian figures add up the top 100 lists those three states publish, so ranks lower down the list are approximate.',
  ],
};
/** The sources note, for the countries a page shows. */
function sources(countries = COUNTRIES) {
  const used = COUNTRIES.filter((c) => countries.includes(c)).map((c) => SOURCE[c]);
  return `Source${used.length > 1 || countries.some((c) => c !== 'us') ? 's' : ''}: ${used.map(([who]) => who).join('; ')}.${used.map(([, note]) => note).join('')}`;
}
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
  ranked(country, rank) ? `#${fmt(rank)}` : `outside the top ${fmt(RANK_LIMIT[country])}`;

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
    const babies = `${fmt(usCount)} babies`;
    if (!ranked('us', pr)) {
      // Ranks past the top 1,000 aren't shown: the pool doesn't hold every name down there.
      out.push(
        `In the US, ${babies} were named ${name} in ${LATEST.us}. It has never been in the top ${fmt(RANK_LIMIT.us)}.`,
      );
    } else if (usRank === pr) {
      const before =
        py === LATEST.us
          ? ' It has never ranked higher since records began in 1880.'
          : pr === 1
            ? ` It first reached #1 in ${py}.`
            : ` It has never ranked higher since records began in 1880, and first reached #${fmt(pr)} in ${py}.`;
      out.push(
        `In the US, ${name} ranked #${fmt(usRank)} in ${LATEST.us}, with ${babies} given the name.${before}`,
      );
    } else {
      const best =
        lastPeak === py
          ? `${name} was most popular in ${py}, when it ranked #${fmt(pr)}`
          : `${name}'s highest rank is #${fmt(pr)}, which it last held in ${lastPeak}`;
      out.push(
        `In the US, ${best}. In ${LATEST.us} it was ${rankText('us', usRank)}, with ${babies} given the name.`,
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

// Charts show ranks 1 to 1,000 on a log scale. The lines are an SVG stretched to fill
// the box; the labels are HTML placed over it, so they stay the same readable size on
// a phone, on a desktop and in the three small charts of a comparison page.
const CHART_FLOOR = 1000;
// A US or UK name missing from a year was given to too few babies to be listed, so it was
// below the floor. The Australian lists stop near 100, so all we know is "not listed":
// short gaps are joined with a dotted line and longer ones left open.
const DOTTED_GAP = 5;
// The first year of each country's records: a line can't start before it.
const RECORDS_FROM = { us: 1880, uk: 1996 };

/** A country's rank in `year` for a chart: a number, or null when it isn't known. */
function chartRank(n, c, year) {
  const [r] = at(n, c, year);
  if (c === 'au') return r != null && r <= CHART_FLOOR ? r : null;
  return Math.min(r ?? CHART_FLOOR, CHART_FLOOR);
}

const charted = (n, c) => years(n, c).filter(([, r]) => r <= RANK_LIMIT[c]);

/**
 * The points and dotted joins of one line between two years. US and UK lines start the year
 * before the name first gets into the top 1,000 and run along the bottom while it is outside.
 */
function lineSegments(n, c, x0, x1) {
  const shown = charted(n, c).filter(([y]) => y >= x0 && y <= x1);
  if (!shown.length) return { segs: [], joins: [] };
  const from = c === 'au' ? x0 : Math.max(x0, RECORDS_FROM[c], shown[0][0] - 1);
  const segs = [];
  let last = null;
  for (let y = from; y <= x1; y++) {
    const r = chartRank(n, c, y);
    if (r == null) continue;
    if (last === y - 1) segs.at(-1).push([y, r]);
    else segs.push([[y, r]]);
    last = y;
  }
  const joins = segs
    .slice(1)
    .map((s, i) => [segs[i].at(-1), s[0]])
    .filter(([a, b]) => b[0] - a[0] - 1 <= DOTTED_GAP);
  return { segs, joins };
}

/** The best rank a chart needs to fit, rounded up to #1, #10 or #100. */
const chartTop = (lines, x0) =>
  10 **
  Math.min(
    2,
    Math.floor(
      Math.log10(
        Math.min(
          ...lines.flatMap(({ n, c }) =>
            charted(n, c)
              .filter(([y]) => y >= x0)
              .map(([, r]) => r),
          ),
        ),
      ),
    ),
  );

/** lines: [{ n, c, css, dot }]. Returns the chart and what its lines need explaining. */
function rankChart({ lines, x0, x1, top, label, esc }) {
  const X = (y) => (((y - x0) / (x1 - x0)) * 1000).toFixed(1);
  const Y = (r) => ((Math.log(r / top) / Math.log(CHART_FLOOR / top)) * 1000).toFixed(1);
  const pct = (v) => `${(v / 10).toFixed(2)}%`;
  const point = ([y, r]) => `${X(y)} ${Y(r)}`;
  const ticks = { 1: [1, 10, 100, 1000], 10: [10, 100, 1000], 100: [100, 200, 500, 1000] }[top];
  const svg = [`<path class="grid" d="${ticks.map((r) => `M0 ${Y(r)}H1000`).join('')}"/>`];
  let dotted = false;
  let floor = false;
  for (const { n, c, css, dot } of lines) {
    const { segs, joins } = lineSegments(n, c, x0, x1);
    if (!segs.length) continue;
    // Two years or more along the bottom need explaining; one is only the line starting.
    if (c !== 'au' && segs.flat().some(([, r], i, all) => r === CHART_FLOOR && all[i + 1]?.[1] === r))
      floor = true;
    if (joins.length) {
      dotted = true;
      svg.push(
        `<path class="line join ${css}" d="${joins.map(([a, b]) => `M${point(a)}L${point(b)}`).join('')}"/>`,
      );
    }
    // A year on its own is a line of no length, which the round line cap draws as a dot.
    svg.push(
      `<path class="line ${css}" d="${segs.map((s) => `M${s.map(point).join('L')}${s.length === 1 ? 'h0' : ''}`).join('')}"/>`,
    );
    const end = segs.at(-1).at(-1);
    if (dot && end[1] < CHART_FLOOR) svg.push(`<path class="line end ${css}" d="M${point(end)}h0"/>`);
  }
  const step = x1 - x0 > 60 ? 20 : x1 - x0 > 20 ? 10 : 5;
  const xs = [];
  for (let y = Math.ceil(x0 / step) * step; y <= x1; y += step) xs.push(y);
  const html = `<div class="chart" role="img" aria-label="${esc(label)}"><div class="plot"><svg viewBox="0 0 1000 1000" preserveAspectRatio="none">${svg.join('')}</svg>${ticks
    .map((r) => `<span class="y" style="top:${pct(Y(r))}">#${fmt(r)}</span>`)
    .join('')}${xs.map((y, i) => `<span class="x${xs.length > 6 && i % 2 ? ' alt' : ''}" style="left:${pct(X(y))}">${y}</span>`).join('')}</div></div>`;
  return { html, dotted, floor };
}

/** Says what a line along the bottom, or a dotted one, means. Empty when there are none. */
function chartNote({ dotted, floor }) {
  const out = [];
  if (floor) out.push('A line along the bottom means the name was outside the top 1,000.');
  if (dotted)
    out.push('Dotted lines cover years when the name was not on the Australian lists.');
  return out.length ? `${out.join(' ')} ` : '';
}

/** The name's rank by year in each country it has charted in, or null if it never has. */
function chart(n, esc) {
  const countries = COUNTRIES.filter((c) => charted(n, c).length);
  if (!countries.length) return null;
  const x1 = Math.max(...Object.values(LATEST));
  const first = Math.min(...countries.map((c) => charted(n, c)[0][0]));
  const x0 = Math.min(Math.floor(first / 10) * 10, 2010);
  const lines = countries.map((c) => ({ n, c, css: c }));
  const { html, ...notes } = rankChart({
    lines,
    x0,
    x1,
    top: chartTop(lines, x0),
    label: `Popularity rank of ${n.name} by year in ${andList(countries.map((c) => COUNTRY[c].place))}`,
    esc,
  });
  const legend = countries
    .map((c) => `<span><i class="${c}"></i>${COUNTRY[c].name}</span>`)
    .join('');
  return { html: `<div class="legend">${legend}</div>\n        ${html}`, note: chartNote(notes) };
}

/** A small trend line for a list row, over the same years for every name of a country. */
function spark(n, c) {
  if (years(n, c).length < 2) return '<span class="spark"></span>';
  const from = c === 'us' ? 1900 : 1996;
  const to = LATEST[c];
  // Just past the end of the published lists.
  const floor = c === 'au' ? 150 : CHART_FLOOR;
  const [w, h, pad] = [120, 32, 2];
  const Y = (r) => pad + (Math.log(Math.min(r, floor)) / Math.log(floor)) * (h - 2 * pad);
  const pts = [];
  for (let y = from; y <= to; y++) {
    pts.push(
      `${(pad + ((y - from) / (to - from)) * (w - 2 * pad)).toFixed(1)},${Y(at(n, c, y)[0] ?? floor).toFixed(1)}`,
    );
  }
  return `<svg viewBox="0 0 ${w} ${h}" class="spark" aria-hidden="true"><polyline points="${pts.join(' ')}" class="line ${c}"/></svg>`;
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

/** The name behind a list row, with the ranks for the sex that list is about. */
const rowName = (row) => (row.pop ? { ...NAMES[row.slug], ...row.pop } : NAMES[row.slug]);

function listRow(list, row, esc) {
  const n = rowName(row);
  const climb = isYearAhead(list) ? biggestClimb(n) : null;
  let main;
  let note;
  let c = climb?.c ?? list.country;
  if (climb) {
    main = `#${climb.to}`;
    note = `${COUNTRY[climb.c].label}, up from ${climbedFrom(climb)}`;
  } else if (list.country === 'best') {
    const [bc, r] = bestRank(n) ?? ['us', null];
    c = bc;
    main = r ? `#${r}` : '';
    note = r ? `in ${COUNTRY[c].place}` : `outside the top ${fmt(RANK_LIMIT.us)}`;
  } else {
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
  return `<li><a href="/names/${row.slug}/" class="row"><div class="row-main"><h3>${esc(n.name)}</h3><p>${esc(firstSentence(n.meaning))}</p></div>${spark(n, c)}<div class="row-rank"><strong>${main}</strong><span>${esc(note)}</span></div></a></li>`;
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
        .map(rowName)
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

/** Where in the US a name ranks highest, from the SSA's state data, or '' with no top 100 state. */
function stateStory(n) {
  const s = n.states;
  if (!s) return '';
  const word = n.series === 'F' ? 'girl' : 'boy';
  const list = (items) => andList(items.map(([state, r]) => `${state} (#${r})`));
  const out = [];
  if (s.first.length > 5)
    out.push(
      `In ${s.year}, ${n.name} was the most popular ${word} name in ${s.first.length} states, including ${andList(s.first.slice(0, 4))}.`,
    );
  else if (s.first.length)
    out.push(
      `In ${s.year}, ${n.name} was the most popular ${word} name in ${andList(s.first)}.${s.best.length ? ` Its next highest ranks were in ${list(s.best)}.` : ''}`,
    );
  else if (s.best.length && s.count > s.best.length)
    out.push(`In ${s.year}, ${n.name} ranked highest in ${list(s.best)}.`);
  const all = s.count === 50;
  // A name in a handful of states: name them all instead of counting them.
  if (!s.first.length && s.count === s.best.length)
    out.push(
      `In ${s.year}, ${n.name} was in the top 100 ${word} names in ${s.count === 1 ? 'one state' : `${s.count} states`}: ${list(s.best)}.`,
    );
  else
    out.push(
      `${out.length ? 'It' : `In ${s.year}, ${n.name}`} was in the top 100 ${word} names in ${all ? 'all 50 states' : `${s.count} of the 50 states`}${
        Math.abs(s.count - s.prevCount) >= 5
          ? `, ${s.count > s.prevCount ? 'up' : 'down'} from ${s.prevCount} in ${s.prevYear}`
          : ''
      }.`,
    );
  return out.join(' ');
}

/** The state and nation rankings a name is in, as links: "#12 in California". */
function regionChips(slug, n, esc) {
  const field = n.series === 'F' ? 'girls' : 'boys';
  const ranks = REGIONS.map((r) => [r, r[field].find((row) => row.slug === slug)]).filter(
    ([, row]) => row,
  );
  // Canada stands in for its provinces, so popular names don't get a wall of links. A name
  // outside Canada's top 100 shows the provinces where it does rank.
  const inCanada = ranks.some(([r]) => r.country === 'ca' && r.countrywide);
  return ranks
    .filter(([r]) => r.country !== 'ca' || r.countrywide || !inCanada)
    .sort(([a], [b]) => (b.country === 'us') - (a.country === 'us'))
    .map(([r, row]) => [`/names/${r.slug}/`, esc(`#${row.rank} in ${r.short}`)]);
}

/** A list's title as it reads mid-sentence: "Greek girl names", "names that mean light". */
function listNoun(list) {
  const title = list.title.split(':')[0];
  return list.group === 'By origin' ? title : title[0].toLowerCase() + title.slice(1);
}

const byRank = (c) => (a, b) => at(a, c)[0] - at(b, c)[0];
const FAQ_NAMES = 4;
const FAQ_GAP = 50;

/**
 * Questions about an origin, meaning, first-letter or short-name list, answered from
 * the three countries' ranks: what is popular where, where the US and UK differ, and
 * what has climbed.
 */
function listFaq(list) {
  const noun = listNoun(list);
  const names = list.rows.map(rowName);
  // Not in highlighted picks (George's calls): Arabic names (except on the Arabic lists),
  // Wren and its variants. The "most popular" answer is a plain ranking, so it leaves nobody out.
  const picks = names.filter(
    (n) =>
      (n.origin !== 'Arabic' || list.slug.startsWith('arabic-')) && !n.name.startsWith('Wren'),
  );
  const faq = [];

  // The British and Australian lists are picked for being less common in the US.
  const abroad = list.slug.startsWith('british-and-australian-');
  const popular = (abroad ? ['uk', 'au'] : COUNTRIES)
    .map((c) => [c, names.filter((n) => ranked(c, at(n, c)[0])).sort(byRank(c))])
    .filter(([, top]) => top.length >= 2)
    .map(
      ([c, top]) =>
        `In ${COUNTRY[c].place}: ${andList(
          top.slice(0, FAQ_NAMES).map((n) => `${n.name} (#${at(n, c)[0]})`),
        )}.`,
    );
  if (popular.length)
    faq.push([
      abroad
        ? 'Which of these names are most popular in the UK and Australia?'
        : `What are the most popular ${noun}?`,
      `These are the highest-ranked names on this list in ${LATEST.us}. ${popular.join(' ')}`,
    ]);

  if (abroad) {
    const rare = picks.filter((n) => !ranked('us', at(n, 'us')[0])).slice(0, 8);
    if (rare.length >= 2)
      faq.push([
        'Which of these names are rarest in the US?',
        `${andList(rare.map((n) => n.name))} were all outside the US top ${fmt(RANK_LIMIT.us)} in ${LATEST.us}.`,
      ]);
  } else {
    const place = (n, c) => (ranked(c, at(n, c)[0]) ? at(n, c)[0] : RANK_LIMIT[c] + 1);
    const ahead = (c, other) =>
      picks
        .filter((n) => place(n, c) <= 200 && place(n, other) - place(n, c) >= FAQ_GAP)
        .sort((a, b) => place(a, c) / place(a, other) - place(b, c) / place(b, other))
        .slice(0, FAQ_NAMES)
        .map(
          (n) =>
            `${n.name} (#${place(n, c)} in ${COUNTRY[c].place}, ${rankText(other, at(n, other)[0])} in ${COUNTRY[other].place})`,
        );
    const [uk, us] = [ahead('uk', 'us'), ahead('us', 'uk')];
    if (uk.length || us.length)
      faq.push([
        `How do ${noun} differ between the UK and the US?`,
        [
          uk.length ? `Some rank much higher in the UK: ${andList(uk)}.` : '',
          us.length ? `Some rank much higher in the US: ${andList(us)}.` : '',
        ]
          .filter(Boolean)
          .join(' '),
      ]);
  }

  const climbs = picks
    .map((n) => [n, biggestClimb(n)])
    .filter(([, k]) => k && (k.from ?? RANK_LIMIT[k.c] + 1) - k.to >= 10)
    .sort(([, a], [, b]) => b.score - a.score)
    .slice(0, FAQ_NAMES)
    .map(([n, k]) => `${n.name} (${climbedFrom(k)} to #${k.to} in ${COUNTRY[k.c].place})`);
  if (climbs.length)
    faq.push([
      `Which ${abroad ? 'of these names' : noun} are getting more popular?`,
      `These are some of the ones that climbed furthest between ${LATEST.us - CLIMB_YEARS} and ${LATEST.us}, among names now in the top 200: ${andList(climbs)}.`,
    ]);
  return faq;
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

/** The app box for the name lists. */
const listCta = ({ badge, esc }) =>
  appCta({
    title: 'Choosing a name with your partner?',
    text: 'Swipe through baby names and find matches with your partner.',
    badge,
    esc,
  });

/** Long lists show the app box after this many names as well as at the end (#954). */
const LIST_CTA_AFTER = 10;

function rowsWithCta(rows, { badge, esc }) {
  if (rows.length < LIST_CTA_AFTER * 2) return `<ol class="rows">${rows.join('')}</ol>`;
  const head = rows.slice(0, LIST_CTA_AFTER).join('');
  const tail = rows.slice(LIST_CTA_AFTER).join('');
  return `<ol class="rows">${head}</ol>${listCta({ badge, esc })}<ol class="rows rows-more" start="${LIST_CTA_AFTER + 1}">${tail}</ol>`;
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
    // Australia's lists stop near 100, so a name past them has no figure to show.
    const tiled = COUNTRIES.filter((c) => {
      const [r, count] = at(n, c);
      return count && (c !== 'au' || ranked(c, r));
    });
    const trend = chart(n, esc);
    const shown = COUNTRIES.filter((c) => tiled.includes(c) || charted(n, c).length);
    const tiles = tiled
      .map((c) => {
        const [r, count] = at(n, c);
        const [big, line, small] = ranked(c, r)
          ? [
              `#${fmt(r)}`,
              `in ${COUNTRY[c].place}, ${LATEST[c]}`,
              c === 'au' ? 'NSW, VIC and QLD' : `${fmt(count)} babies`,
            ]
          : [fmt(count), `babies in ${COUNTRY[c].place}, ${LATEST[c]}`, rankText(c, r)];
        return `<div class="stat"><span class="flag ${c}">${COUNTRY[c].label}</span><strong>${big}</strong><span>${line}</span><small>${small}</small></div>`;
      })
      .join('');
    const best = bestRank(n);
    const states = stateStory(n);
    const inRegions = regionChips(slug, n, esc);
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
${trend ? `        ${trend.html}\n` : ''}        <p class="source">${trend?.note ?? ''}${sources(shown)}</p>
      </div>${
        liked.length
          ? `
      <div class="block"><h2>People who like ${esc(n.name)} also like</h2><p class="muted">From swipes in the Bambino app. Each name here was liked by 5 or more people who liked ${esc(n.name)}.</p>
        ${chips(liked.map((s) => [`/names/${s}/`, esc(NAMES[s].name)]))}
      </div>`
          : ''
      }
      ${signupForm({ variant: 'card', source: `name:${slug}`, esc })}${appCta({ title: `See if your partner likes ${n.name} too`, text: 'Swipe through baby names and find matches with your partner.', badge, esc })}${
        states || inRegions.length
          ? `
      <div class="block"><h2>${esc(n.name)} by state and region</h2>${states ? `<p>${esc(states)}</p>` : ''}
        ${inRegions.length ? `<p class="muted">${inRegions.length > 1 ? 'Its rank in the latest top 100 for each place:' : 'Its rank in the latest top 100:'}</p>${chips(inRegions)}` : ''}
      </div>`
          : ''
      }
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
    const faq = isYearAhead(list)
      ? yearAheadFaq(list)
      : list.country === 'best'
        ? listFaq(list)
        : null;
    if (isYearAhead(list)) {
      more.unshift(
        [REPORT_PATH, `Baby name report ${REPORT.year}`],
        ['/names/couples-agree/', 'The names couples agree on'],
      );
    }
    const body = `    <article class="wrap names-page">
      <nav class="crumbs" aria-label="Breadcrumb"><a href="/names/">Baby names</a> › ${esc(list.title)}</nav>
      <h1 class="list-title">${esc(list.title)}</h1>
      <p class="lede">${esc(list.intro)}</p>
      ${rowsWithCta(
        list.rows.map((row) => listRow(list, row, esc)),
        { badge, esc },
      )}
      ${signupForm({ variant: 'card', source: `list:${list.slug}`, esc })}${listCta({ badge, esc })}
      ${faq ? `${faqBlock(faq, esc)}\n      ` : ''}<div class="block"><h2>More lists</h2>${chips(more, 'plain')}</div>
      <p class="source">${sources(list.country === 'best' ? COUNTRIES : [list.country])}</p>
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
          ? `<div class="block"><h2>By state, province and country</h2>${chips(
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
  const given = ['us', 'ca'].includes(r.country) ? 'given to babies born' : 'registered';
  return `The 100 most popular girl and boy names ${given} in ${r.place} in ${r.year}, from ${r.source}. ${tops}${r.prevYear ? `, and the list shows how each name moved since ${r.prevYear}` : ''}.`;
}

/** What is particular to a state or nation, from its own list set against the others. */
function regionFaq(r) {
  const [g, b] = [r.girls[0], r.boys[0]];
  const both = (girls, boys) =>
    [
      girls.length ? `For girls: ${andList(girls)}.` : '',
      boys.length ? `For boys: ${andList(boys)}.` : '',
    ]
      .filter(Boolean)
      .join(' ');
  const elsewhere = (places) => {
    const missing = places.every((e) => !e.rank || e.rank > e.limit);
    if (missing && places.length > 1)
      return `outside the top ${fmt(places[0].limit)} in ${andList(places.map((e) => e.place))}`;
    return andList(
      places.map((e) =>
        e.rank && e.rank <= e.limit
          ? `#${e.rank} in ${e.place}`
          : `outside the top ${fmt(e.limit)} in ${e.place}`,
      ),
    );
  };
  const standout = (s) => `${s.name} (#${s.rank} here, ${elsewhere(s.elsewhere)})`;
  const riser = (s) => `${s.name} (#${s.prev} to #${s.rank})`;
  const rest =
    r.country === 'us'
      ? 'the US as a whole'
      : andList(REGIONS.filter((o) => o !== r && o.country === r.country && !o.countrywide).map((o) => o.place));
  const { standouts, risers } = r;
  const faq = [
    [
      `What are the most popular baby names in ${r.place}?`,
      `In ${r.year}, ${g.name} was the most popular girl name in ${r.place}, given to ${fmt(g.count)} babies, and ${b.name} was the most popular boy name, given to ${fmt(b.count)}.`,
    ],
  ];
  if (standouts.girls.length || standouts.boys.length)
    faq.push([
      `Which names are more popular in ${r.place} than in ${rest}?`,
      `These are some of the names that rank at least 20 places higher in ${r.place}. ${both(standouts.girls.map(standout), standouts.boys.map(standout))}`,
    ]);
  if (risers.girls.length || risers.boys.length)
    faq.push([
      `Which names are getting more popular in ${r.place}?`,
      `These are some of the names that climbed furthest within the top 100 between ${r.prevYear} and ${r.year}. ${both(risers.girls.map(riser), risers.boys.map(riser))}`,
    ]);
  return faq;
}

/** Writes a page per state and nation (/names/nsw-baby-names/ and so on). */
function writeRegions({ layout, write, esc, badge, siteUrl }) {
  for (const r of REGIONS) {
    const path = `/names/${r.slug}/`;
    const title = `${regionTitle(r)}, ${r.year}`;
    const faq = regionFaq(r);
    const country = { au: 'australia', uk: 'uk', us: 'us' }[r.country];
    const national = LISTS.filter(
      (l) => l.slug.startsWith('top-') && l.slug.endsWith(`-names-${country}`),
    );
    // US states link US states and Canadian pages link each other; the Australian, UK and
    // Irish pages link one another.
    const family = (x) => (['us', 'ca'].includes(x.country) ? x.country : 'other');
    const others = REGIONS.filter((o) => o !== r && family(o) === family(r)).map((o) => [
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
    // Only the first list gets the extra app box; one also follows the second.
    const section = (field) => {
      const rows = r[field].map((row) => regionRow(r, row, esc));
      const list =
        field === 'girls'
          ? rowsWithCta(rows, { badge, esc })
          : `<ol class="rows">${rows.join('')}</ol>`;
      return `<div class="block"><h2>Top 100 ${WORD[field]} names in ${esc(r.place)}, ${r.year}</h2>${list}</div>`;
    };
    const note =
      r.country === 'us'
        ? `Source: ${r.source}, ${r.year} baby names by state, from applications for Social Security cards. Ranks are by the number of babies given each name in ${r.place}, and names with the same count share a rank. Spellings are counted separately, as in the official figures. Moves compare with ${r.prevYear}. For the whole country, see the US top 100.`
        : r.country === 'au'
        ? `Source: ${r.source}, ${r.year} top 100 names. Ranks and counts are the registry's own; names with the same count share a rank, so a list can run a little past 100. Moves compare with the registry's ${r.prevYear} list. For Australia as a whole, see our combined New South Wales, Victoria and Queensland rankings.`
        : r.slug === 'canada-baby-names'
        ? `Source: Statistics Canada, first names at birth, ${r.year}. Ranks are by the number of babies given each name across Canada, and names with the same count share a rank. The published list has no accents, so Chloé appears as Chloe. Spellings are otherwise counted separately, as in the official figures. Moves compare with ${r.prevYear}.`
        : r.slug === 'quebec-baby-names'
        ? `Source: ${r.source}, ${r.year} baby names. Ranks are by the number of babies given each name, and names with the same count share a rank. The published list has no accents, so Édouard appears as Edouard. Moves compare with ${r.prevYear}.`
        : `Source: ${r.source}, ${r.year} baby names. Ranks are by the number of babies given each name, and names with the same count share a rank. Spellings are counted separately, as in the official figures. Moves compare with ${r.prevYear}.`;
    const body = `    <article class="wrap names-page">
      <nav class="crumbs" aria-label="Breadcrumb"><a href="/names/">Baby names</a> › ${esc(regionTitle(r))}</nav>
      <h1 class="list-title">${esc(title)}</h1>
      <p class="lede">${esc(regionIntro(r))}</p>
      <div class="block stats stats-names">${tiles}${climber}</div>
      ${section('girls')}
      ${signupForm({ variant: 'card', source: `region:${r.slug}`, esc })}
      ${section('boys')}
      ${listCta({ badge, esc })}
      ${faqBlock(faq, esc)}
      <div class="block"><h2>More rankings</h2>${chips(
        [...national.map((l) => [`/names/${l.slug}/`, esc(l.title)]), ...others],
        'plain',
      )}</div>
      <p class="source">${esc(note)}</p>
    </article>`;
    const description = `The top 100 girl and boy names in ${r.place} in ${r.year}, with ${r.slug === 'canada-baby-names' ? 'ranks' : 'official ranks'}, the number of babies and how each name moved since ${r.prevYear ?? 'the year before'}. #1: ${r.girls[0].name} and ${r.boys[0].name}.`;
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
          faqPage(faq),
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
    `Free pages on ${siteUrl.replace('https://', '')} with popularity in the US, the UK and Australia side by side. ${sources()}`,
    '',
    `- [Baby names A to Z](${siteUrl}/names/): ${Object.keys(NAMES).length} popular names, each with meaning, origin, pronunciation and rank history`,
    `- [Do we agree?](${siteUrl}/do-we-agree/): a free baby name game for two in the browser. One partner swipes through 20 names and sends a link, the other swipes the same 20, and both see the names they each liked`,
    `- [Bambino baby name report ${REPORT.year}](${siteUrl}${REPORT_PATH}): ${reportFindings()
      .map(([, sentence]) => sentence)
      .join(' ')} These figures describe Bambino users, not all parents. CSV and CC BY 4.0 licence on the page`,
    `- [The baby names couples agree on](${siteUrl}/names/couples-agree/): about ${swipes} swipes in Bambino. ${t.likePct}% of swipes are a like, and when one partner likes a name, the other likes it too ${t.partnerAlsoLikedPct}% of the time. These figures describe Bambino users, not all parents`,
  ];
  if (REGIONS.length) {
    lines.push('', '### By state, province and country', '');
    for (const r of REGIONS)
      lines.push(
        `- [${regionTitle(r)}, ${r.year}](${siteUrl}/names/${r.slug}/): the ${r.slug === 'canada-baby-names' ? '' : 'official '}top 100 girl and boy names, from ${r.source}`,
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
// Line and swatch colours, in styles.css.
const PAIR_CSS = ['pair-a', 'pair-b'];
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

const PAIR_SINCE = 1996;

function pairChart(pair, c, top, esc) {
  return rankChart({
    lines: pair.map((s, i) => ({ n: NAMES[s], c, css: PAIR_CSS[i], dot: true })),
    x0: PAIR_SINCE,
    x1: LATEST[c],
    top,
    label: `Rank of ${pairTitle(pair).replace(' or ', ' and ')} in ${COUNTRY[c].place} by year`,
    esc,
  });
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
      `<div class="compare-card"><div class="bar ${PAIR_CSS[i]}"></div><h2>${esc(n.name)}</h2><p class="say"><strong>${esc(n.phonetic)}</strong></p><p>${esc(n.origin)} origin. ${esc(firstSentence(n.meaning))}</p><a href="/names/${s}/">More about ${esc(n.name)} ›</a></div>`;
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
    const chartCountries = COUNTRIES
      // Skip a country where neither name has spent a few years in the top 500: its chart would be empty.
      .filter((c) =>
        pair.some(
          (s) =>
            years(NAMES[s], c).filter(([y, r]) => y >= PAIR_SINCE && r <= 500).length >= 5,
        ),
      );
    // One scale for all of a page's charts, so they can be read against each other.
    const top = chartTop(
      chartCountries.flatMap((c) => pair.map((s) => ({ n: NAMES[s], c }))),
      PAIR_SINCE,
    );
    const drawn = chartCountries.map((c) => pairChart(pair, c, top, esc));
    const charts = chartCountries
      .map((c, i) => `<div><h3>${placeTitle(c)}</h3>${drawn[i].html}</div>`)
      .join('');
    const note = chartNote({
      dotted: drawn.some((d) => d.dotted),
      floor: drawn.some((d) => d.floor),
    });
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
      <div class="block trend"><h2>Since ${PAIR_SINCE}</h2>
        <div class="legend">${[a, b].map((n, i) => `<span><i class="${PAIR_CSS[i]}"></i>${esc(n.name)}</span>`).join('')}</div>
        <div class="compare-charts">${charts}</div>
        <p class="source">${note}${sources()}</p>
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
