/**
 * Pinterest pins for bambinobaby.xyz (George picked designs A + B, with C now
 * and then, 2026-12-15; mockups in project files designs/pinterest/).
 *
 *   A: one pin per list page (top six names with a short meaning)
 *   B: one pin per name page (name, origin, meaning, 2025 US/UK/AU ranks)
 *   C: the app pin (headline, positioning line, real app screenshot)
 *
 * The state and country ranking pages use layout A, with each name's rank.
 *
 * build.mjs calls writePins() when the packages in website/package.json are
 * installed (Netlify installs them), so the PNGs are made at deploy time and
 * never committed (website/public/pins/ is gitignored). Pinterest takes them
 * from the RSS feed that netlify/edge-functions/pins-feed.js serves at
 * /pins.xml, a few a day, in the order of manifest.json.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const W = 1000;
const H = 1500;
const INNER = W - 2 * 76;
const INK = '#2d1b4e';
const MUTED = '#6b5b7b';
const MINT = '#34d399';
const MINT_DEEP = '#059669';
const WASH = '#ecfdf5';
const BG = '#f7fdf9';
const LINE = '#d9f2e4';
const PINK = '#ff5c8a';

const font = (f) => readFileSync(join(HERE, 'fonts', f));
const dataUri = (path, type) => `data:${type};base64,${readFileSync(path).toString('base64')}`;

// Tiny element helper for satori (it takes React-like objects, no JSX needed).
const h = (type, style, ...children) => ({
  type,
  props: {
    style: { display: 'flex', boxSizing: 'border-box', ...style },
    children: children.flat().filter((c) => c != null),
  },
});
const img = (src, style) => ({ type: 'img', props: { src, style } });

function brand(icon) {
  return h(
    'div',
    { alignItems: 'center', gap: 14, fontFamily: 'Alfa', fontSize: 40, color: MINT_DEEP },
    img(icon, { width: 56, height: 56, borderRadius: 14 }),
    'bambino',
  );
}

function foot(text) {
  return h(
    'div',
    {
      position: 'absolute',
      left: 76,
      right: 76,
      bottom: 64,
      justifyContent: 'space-between',
      alignItems: 'center',
      fontSize: 30,
      color: MUTED,
    },
    h('div', {}, text),
    h('div', { fontFamily: 'Gabarito', fontSize: 34, color: MINT_DEEP }, 'bambinobaby.xyz'),
  );
}

const page = (...children) =>
  h(
    'div',
    {
      width: W,
      height: H,
      position: 'relative',
      flexDirection: 'column',
      background: BG,
      paddingTop: 80,
      paddingLeft: 76,
      fontFamily: 'Inter',
      color: INK,
    },
    ...children,
  );

/**
 * George (2026-12-13): no Arabic names in marketing visuals. Pins follow it:
 * no pins for Arabic-origin names or the Arabic lists, and list pins skip them.
 */
export const skipName = (n) => /arabic/i.test(n.origin ?? '');
const skipList = (l) => /arabic/.test(l.slug);

/** "Latin, "light"" style gloss from a name's meaning, or the origin alone. */
export function gloss(n) {
  const m = n.meaning ?? '';
  const q =
    m.match(/mean(?:s|ing)\s+(?:simply\s+)?['"‘“]([a-z][a-z ,'-]{1,28}?)['"’”]/i)?.[1] ??
    m.match(/['"‘“]([a-z][a-z ,-]{1,28}?)['"’”]/)?.[1];
  return q ? `${n.origin}, "${q.replace(/[ ,]+$/, '')}"` : n.origin;
}

/** First sentence of the meaning, cut at a word if it runs long. */
export function shortMeaning(text, max = 150) {
  const first = (text ?? '').split(/(?<=[.!?]['"’”]?)\s+(?=[A-Z])/)[0].trim();
  if (first.length <= max) return first;
  return `${first.slice(0, first.lastIndexOf(' ', max - 1)).replace(/[,;:]$/, '')}…`;
}

function listPin(list, NAMES, icon) {
  const rows = list.rows
    .map((r) => NAMES[r.slug])
    .filter((n) => n && !skipName(n))
    .slice(0, 6)
    .map((n) => ({ name: n.name, note: gloss(n) }));
  return rowsPin(list.title, rows, icon);
}

/**
 * A ranking page's pin: its top three girl and boy names, each with its rank.
 * Null where the no-Arabic-names rule would leave a gap in a top three (England
 * and Wales in 2025), since a ranking can't quietly skip its first name.
 */
export function regionRows(region, NAMES) {
  const top = (rows, who) =>
    rows.slice(0, 3).map((r) => ({
      name: r.name,
      note: `#${r.rank} for ${who} in ${region.year}`,
      skip: skipName(NAMES[r.slug] ?? {}) || /arabic/i.test(r.meaning ?? ''),
    }));
  const rows = [...top(region.girls, 'girls'), ...top(region.boys, 'boys')];
  return rows.some((r) => r.skip) ? null : rows;
}

function rowsPin(title, rows, icon) {
  const words = title.split(' ');
  const last = words.pop();
  return page(
    brand(icon),
    h(
      'div',
      { marginTop: 70, fontWeight: 600, fontSize: 32, color: MINT_DEEP, letterSpacing: 1 },
      'BABY NAME IDEAS',
    ),
    h(
      'div',
      {
        marginTop: 12,
        flexWrap: 'wrap',
        width: INNER,
        fontFamily: 'Gabarito',
        fontSize: title.length > 30 ? 84 : 100,
        lineHeight: 1.04,
      },
      `${words.join(' ')} `,
      h('span', { color: MINT }, last),
    ),
    h(
      'div',
      { flexDirection: 'column', gap: 18, marginTop: 52, width: INNER },
      rows.map((n) =>
        h(
          'div',
          {
            background: '#fff',
            border: `2px solid ${LINE}`,
            borderRadius: 24,
            padding: '20px 28px',
            alignItems: 'center',
            gap: 22,
          },
          h('div', { fontFamily: 'Gabarito', fontSize: 50, width: 260 }, n.name),
          h('div', { fontSize: 26, color: MUTED, width: 500 }, n.note),
        ),
      ),
    ),
    foot('More names and meanings at'),
  );
}

const GENDER = { F: "Girl's name", M: "Boy's name", N: 'Gender-neutral name' };
const PLACE = { us: 'US', uk: 'UK', au: 'Australia' };

function rankAt(n, c, LATEST) {
  const s = n[c];
  if (!s) return null;
  return s.rank[LATEST[c] - s.start] ?? null;
}

function namePin(n, LATEST, LIMIT, icon) {
  const size = Math.min(200, Math.floor(848 / (n.name.length * 0.6)));
  const sex =
    n.gender === 'N' ? (n.series === 'F' ? 'girls' : 'boys') : n.gender === 'F' ? 'girls' : 'boys';
  const ranks = ['us', 'uk', 'au']
    .map((c) => [c, rankAt(n, c, LATEST)])
    .filter(([c, r]) => r != null && r <= LIMIT[c]);
  return page(
    brand(icon),
    h(
      'div',
      { marginTop: 120, fontWeight: 600, fontSize: 34, color: MINT_DEEP },
      `${GENDER[n.gender]} · ${n.origin}`,
    ),
    h('div', { fontFamily: 'Gabarito', fontSize: size, lineHeight: 1, marginTop: 10 }, n.name),
    h('div', { height: 10, width: 220, background: PINK, borderRadius: 5, marginTop: 18 }),
    n.phonetic
      ? h(
          'div',
          { fontSize: 36, color: MUTED, marginTop: 30 },
          'Say it ',
          h('span', { fontWeight: 600, color: INK }, n.phonetic),
        )
      : null,
    h(
      'div',
      {
        marginTop: 40,
        width: INNER,
        background: '#fff',
        border: `2px solid ${LINE}`,
        borderRadius: 28,
        padding: '34px 36px',
        fontSize: 36,
        lineHeight: 1.4,
        color: '#4b3b63',
      },
      shortMeaning(n.meaning),
    ),
    ranks.length
      ? h(
          'div',
          { flexDirection: 'column' },
          h(
            'div',
            { gap: 20, marginTop: 40, width: INNER },
            ranks.map(([c, r]) =>
              h(
                'div',
                {
                  flex: 1,
                  flexDirection: 'column',
                  alignItems: 'center',
                  background: WASH,
                  borderRadius: 26,
                  padding: '26px 24px',
                },
                h('div', { fontFamily: 'Gabarito', fontSize: 72, color: MINT_DEEP }, `#${r}`),
                h('div', { fontSize: 26, color: MUTED }, PLACE[c]),
              ),
            ),
          ),
          h(
            'div',
            { marginTop: 16, fontSize: 24, color: '#8a7d99' },
            `Popularity rank for ${sex} in ${LATEST.us}`,
          ),
        )
      : null,
    foot('Meaning and popularity at'),
  );
}

function appPin(icon, shot) {
  return page(
    brand(icon),
    h(
      'div',
      {
        marginTop: 60,
        flexWrap: 'wrap',
        width: INNER,
        fontFamily: 'Gabarito',
        fontSize: 96,
        lineHeight: 1.04,
      },
      'Find a name ',
      h('span', { color: MINT }, 'you both love.'),
    ),
    h(
      'div',
      { fontSize: 34, color: MUTED, marginTop: 22, lineHeight: 1.35, maxWidth: 820 },
      'Swipe through baby names and find matches with your partner.',
    ),
    h(
      'div',
      {
        position: 'absolute',
        left: 265,
        top: 560,
        width: 470,
        height: 960,
        borderRadius: 72,
        background: '#1d1d1f',
        padding: 16,
      },
      h(
        'div',
        { width: 438, height: 928, borderRadius: 58, overflow: 'hidden', background: WASH },
        img(shot, { width: 438, height: 952 }),
      ),
    ),
    h('div', {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      height: 220,
      backgroundImage: `linear-gradient(to bottom, rgba(247,253,249,0), ${BG} 55%)`,
    }),
    foot('Free on the App Store'),
  );
}

// pins-feed.js releases pins by their place in the manifest, 20 a day from 15
// December 2026, so anything added later goes after the pins already out. 380 is
// where 3 January 2027 starts. Links from there on say they came from Pinterest,
// since its app often sends no referrer; earlier links stay as they were published.
const ADDED_FROM = 380;
const fromPinterest = (it) => ({ ...it, link: `${it.link}?utm_source=pinterest` });
const REGION_ORDER = ['us', 'ca', 'au', 'uk', 'ie'];

/** Puts one extra pin after every three others, from place `from` on. */
export function mixIn(items, extra, from = ADDED_FROM) {
  const out = items.slice(0, from);
  const rest = items.slice(from);
  const queue = [...extra];
  while (rest.length || queue.length) {
    if (queue.length) out.push(queue.shift());
    out.push(...rest.splice(0, 3));
  }
  return out;
}

/** Renders every pin into outDir and writes outDir/manifest.json. */
export async function writePins({ data, outDir, siteUrl }) {
  const { default: satori } = await import('satori');
  const { Resvg } = await import('@resvg/resvg-js');
  const fonts = [
    { name: 'Inter', data: font('inter-regular.otf'), weight: 400 },
    { name: 'Inter', data: font('inter-semibold.otf'), weight: 600 },
    { name: 'Gabarito', data: font('gabarito-800.ttf'), weight: 800 },
    { name: 'Alfa', data: font('alfa-slab-one.ttf'), weight: 400 },
  ];
  const icon = dataUri(join(HERE, '..', '..', 'src', 'icon.png'), 'image/png');
  const shot = dataUri(join(HERE, '..', 'og', 'ivy-card.png'), 'image/png');
  mkdirSync(outDir, { recursive: true });

  const render = async (tree, file) => {
    const svg = await satori(tree, { width: W, height: H, fonts });
    const png = new Resvg(svg, { fitTo: { mode: 'width', value: W } }).render().asPng();
    writeFileSync(join(outDir, file), png);
  };

  const { names: NAMES, lists: LISTS, regions: REGIONS, latest: LATEST, rankLimit: LIMIT } = data;
  const listItems = [];
  for (const l of LISTS.filter((x) => !skipList(x))) {
    await render(listPin(l, NAMES, icon), `list-${l.slug}.png`);
    listItems.push({
      id: `list-${l.slug}`,
      title: l.title,
      description: `${l.intro} Find meanings and US, UK and Australian popularity on Bambino.`,
      link: `${siteUrl}/names/${l.slug}/`,
      image: `${siteUrl}/pins/list-${l.slug}.png`,
    });
  }
  const regionItems = [];
  const order = (r) => REGION_ORDER.indexOf(r.country);
  for (const r of [...REGIONS].sort((a, b) => order(a) - order(b))) {
    const rows = regionRows(r, NAMES);
    if (!rows) continue;
    const title = `Most popular baby names in ${r.place}`;
    await render(rowsPin(title, rows, icon), `region-${r.slug}.png`);
    regionItems.push({
      id: `region-${r.slug}`,
      title: `${title}, ${r.year}`,
      description: `The top 100 girl and boy names in ${r.place} in ${r.year}, from ${r.source}, with meanings and the names climbing fastest.`,
      link: `${siteUrl}/names/${r.slug}/`,
      image: `${siteUrl}/pins/region-${r.slug}.png`,
    });
  }
  // Names in order of their best 2025 rank in any country, so the most
  // searched-for names go out first.
  const best = (n) => Math.min(...['us', 'uk', 'au'].map((c) => rankAt(n, c, LATEST) ?? 1e9));
  const nameItems = [];
  for (const [slug, n] of Object.entries(NAMES).sort((a, b) => best(a[1]) - best(b[1]))) {
    if (skipName(n)) continue;
    await render(namePin(n, LATEST, LIMIT, icon), `name-${slug}.png`);
    nameItems.push({
      id: `name-${slug}`,
      title: `${n.name}: name meaning, origin and popularity`,
      description: `${shortMeaning(n.meaning, 300)} See how ${n.name} ranks in the US, UK and Australia on Bambino.`,
      link: `${siteUrl}/names/${slug}/`,
      image: `${siteUrl}/pins/name-${slug}.png`,
    });
  }
  await render(appPin(icon, shot), 'app.png');
  const app = {
    id: 'app',
    title: 'Bambino: the baby name app for couples',
    description:
      'Bambino helps couples choose a baby name together. Swipe through baby names and find matches with your partner.',
    link: `${siteUrl}/`,
    image: `${siteUrl}/pins/app.png`,
  };

  // One list pin for every ~17 name pins, so both run out together.
  const items = [];
  const every = Math.max(1, Math.round(nameItems.length / Math.max(1, listItems.length)));
  let li = 0;
  nameItems.forEach((it, i) => {
    if (i % every === 0 && li < listItems.length) items.push(listItems[li++]);
    items.push(it);
  });
  items.push(...listItems.slice(li));
  const all = mixIn(items, regionItems).map((it, i) => (i < ADDED_FROM ? it : fromPinterest(it)));
  writeFileSync(
    join(outDir, 'manifest.json'),
    JSON.stringify({ app: fromPinterest(app), items: all }),
  );
  return all.length + 1;
}
