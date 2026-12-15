/**
 * Share cards (#625): the image a couple's shared link previews as in
 * iMessage, WhatsApp and other chats. George picked the designs and copy on
 * 2026-12-15 (mockups in project files designs/share-card/):
 *
 *   name: the name a couple chose ("We've found our name")
 *   list: their shortlist, up to five names ("Our shortlist")
 *   pick: their top three for family to vote on ("Which would you pick?")
 *
 * netlify/functions/card.mjs serves them at /c/<kind>.png and a small page
 * with Open Graph tags at /c/<kind>. Names must be in Bambino's name pool
 * (kit/card/names.json, written by build.mjs), so nobody can put their own
 * words on a card that carries our domain.
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gloss, shortMeaning } from '../pins/pins.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));

// A file by its path from website/. Locally that's two folders up from here;
// in the Netlify function this module is bundled into the function file, and
// netlify.toml's included_files sit under the task root (the working folder).
function site(rel) {
  const roots = [join(HERE, '..', '..'), process.env.LAMBDA_TASK_ROOT, process.cwd()].filter(
    Boolean,
  );
  const hit = roots.map((r) => join(r, rel)).find((p) => existsSync(p));
  if (!hit) throw new Error(`card: missing ${rel} (looked in ${roots.join(', ')})`);
  return hit;
}
export const W = 1080;
export const H = 1350;
const PAD = 84;
const INNER = W - 2 * PAD;
const INK = '#2d1b4e';
const MUTED = '#6b5b7b';
const MINT = '#34d399';
const MINT_DEEP = '#059669';
const WASH = '#ecfdf5';
const BG = '#f7fdf9';
const LINE = '#d9f2e4';
const STRONG = '#b8e6cd';
const PINK = '#ff5c8a';

export const KINDS = { name: 1, list: 5, pick: 3 };

const h = (type, style, ...children) => ({
  type,
  props: {
    style: { display: 'flex', boxSizing: 'border-box', ...style },
    children: children.flat().filter((c) => c != null),
  },
});
const img = (src, style) => ({ type: 'img', props: { src, style } });

let assets;
function load() {
  if (assets) return assets;
  const font = (f) => readFileSync(site(`kit/pins/fonts/${f}`));
  assets = {
    fonts: [
      { name: 'Inter', data: font('inter-regular.otf'), weight: 400 },
      { name: 'Inter', data: font('inter-semibold.otf'), weight: 600 },
      { name: 'Gabarito', data: font('gabarito-800.ttf'), weight: 800 },
      { name: 'Alfa', data: font('alfa-slab-one.ttf'), weight: 400 },
    ],
    icon: `data:image/png;base64,${readFileSync(site('src/icon.png')).toString('base64')}`,
    names: JSON.parse(readFileSync(site('kit/card/names.json'), 'utf8')),
  };
  return assets;
}

/** Looks a name up in the pool: { name, origin, phonetic, meaning, page } or null. */
export function lookup(raw) {
  const row = load().names[String(raw).trim().toLowerCase()];
  if (!row) return null;
  const [name, origin, phonetic, meaning, page] = row;
  return { name, origin, phonetic, meaning, page: page === 1 };
}

/**
 * Reads a card request: kind from the path, names from ?n= (comma separated),
 * a count from ?s=. Returns null if anything doesn't check out.
 */
export function parse(kind, params) {
  const max = KINDS[kind];
  if (!max) return null;
  const raw = (params.get('n') ?? '').split(',').filter(Boolean);
  const min = kind === 'pick' ? 2 : 1;
  if (raw.length < min || raw.length > max) return null;
  const names = raw.map(lookup);
  if (names.some((n) => !n)) return null;
  const s = params.get('s');
  const count = s && /^\d{1,6}$/.test(s) ? Number(s) : null;
  return { kind, names, count };
}

const fmt = (n) => n.toLocaleString('en-US');

// The pins' short gloss, minus ones that only echo the name ("Latin, "juniperus"").
function rowGloss(n) {
  const g = gloss(n);
  const q = g.match(/"(.*)"/)?.[1]?.toLowerCase() ?? '';
  return q.startsWith(n.name.toLowerCase().slice(0, 4)) ? n.origin : g;
}

function brand(icon) {
  return h(
    'div',
    { alignItems: 'center', gap: 16, fontFamily: 'Alfa', fontSize: 46, color: MINT_DEEP },
    img(icon, { width: 64, height: 64, borderRadius: 16 }),
    'bambino',
  );
}

const foot = () =>
  h(
    'div',
    {
      position: 'absolute',
      left: PAD,
      right: PAD,
      bottom: 72,
      justifyContent: 'space-between',
      alignItems: 'center',
      fontSize: 30,
      color: MUTED,
    },
    h('div', {}, 'Find a name you both love'),
    h('div', { fontFamily: 'Gabarito', fontSize: 36, color: MINT_DEEP }, 'bambinobaby.xyz'),
  );

const page = (icon, ...children) =>
  h(
    'div',
    {
      width: W,
      height: H,
      position: 'relative',
      flexDirection: 'column',
      background: BG,
      padding: PAD,
      fontFamily: 'Inter',
      color: INK,
    },
    brand(icon),
    ...children,
    foot(),
  );

// Headline with one word in mint, e.g. "Our shortlist".
const headline = (before, mint, after, size, top) =>
  h(
    'div',
    {
      marginTop: top,
      flexWrap: 'wrap',
      width: INNER,
      fontFamily: 'Gabarito',
      fontSize: size,
      lineHeight: 1.05,
    },
    before,
    h('span', { color: MINT, margin: '0 0.22em' }, mint),
    after,
  );

function nameCard(n, count, icon) {
  // Fit the name on one line: Gabarito 800 runs about 0.58em a letter.
  const size = Math.min(196, Math.floor(INNER / (n.name.length * 0.58)));
  return page(
    icon,
    h(
      'div',
      { marginTop: 150, fontWeight: 600, fontSize: 34, color: MINT_DEEP },
      "We've found our name",
    ),
    h(
      'div',
      { marginTop: 18, fontFamily: 'Gabarito', fontSize: size, lineHeight: 1, letterSpacing: -1 },
      n.name,
    ),
    h('div', { width: 180, height: 12, borderRadius: 6, background: PINK, margin: '34px 0 40px' }),
    h(
      'div',
      { fontSize: 36, color: MUTED },
      n.phonetic ? 'Say it ' : '',
      n.phonetic
        ? h('span', { fontWeight: 600, color: INK, margin: '0 0.25em' }, n.phonetic)
        : null,
      n.phonetic ? `· ${n.origin}` : n.origin,
    ),
    n.meaning
      ? h(
          'div',
          {
            marginTop: 36,
            background: '#fff',
            border: `2px solid ${LINE}`,
            borderRadius: 28,
            padding: '34px 38px',
            fontSize: 36,
            lineHeight: 1.4,
          },
          shortMeaning(n.meaning, 120),
        )
      : null,
    count
      ? h(
          'div',
          { marginTop: 34, fontSize: 32, color: MUTED },
          `Out of ${fmt(count)} names, this is the one we both loved.`,
        )
      : null,
  );
}

function listCard(names, count, icon) {
  return page(
    icon,
    h(
      'div',
      { marginTop: 70, fontFamily: 'Gabarito', fontSize: 96, lineHeight: 1.05 },
      'Our ',
      h('span', { color: MINT, marginLeft: 24 }, 'shortlist'),
    ),
    h(
      'div',
      { marginTop: 10, marginBottom: 40, fontSize: 32, color: MUTED },
      count && count > names.length
        ? `We've both liked ${fmt(count)} names. These are our favourites.`
        : names.length === 1
          ? 'The name we both like so far.'
          : `The ${names.length} names we both like so far.`,
    ),
    ...names.map((n, i) =>
      h(
        'div',
        {
          alignItems: 'center',
          gap: 28,
          background: i === 0 ? WASH : '#fff',
          border: `2px solid ${i === 0 ? MINT : LINE}`,
          borderRadius: 26,
          padding: '24px 32px',
          marginBottom: 16,
        },
        h(
          'div',
          { width: 40, fontFamily: 'Gabarito', fontSize: 34, color: MINT_DEEP },
          String(i + 1),
        ),
        h(
          'div',
          { width: 300, fontFamily: 'Gabarito', fontSize: n.name.length > 9 ? 46 : 56 },
          n.name,
        ),
        h('div', { flex: 1, fontSize: 28, color: MUTED }, rowGloss(n)),
      ),
    ),
  );
}

function pickCard(names, icon) {
  return page(
    icon,
    headline('Which would', 'you', 'pick?', 96, 80),
    h('div', { height: 50 }),
    ...names.map((n, i) =>
      h(
        'div',
        {
          alignItems: 'center',
          gap: 34,
          background: '#fff',
          border: `2px solid ${LINE}`,
          borderRadius: 30,
          padding: '34px 40px',
          marginBottom: 22,
        },
        h(
          'div',
          {
            width: 88,
            height: 88,
            flexShrink: 0,
            borderRadius: 44,
            background: WASH,
            border: `2px solid ${STRONG}`,
            alignItems: 'center',
            justifyContent: 'center',
            fontFamily: 'Gabarito',
            fontSize: 44,
            color: MINT_DEEP,
          },
          'ABC'[i],
        ),
        h(
          'div',
          { flexDirection: 'column' },
          h(
            'div',
            { fontFamily: 'Gabarito', fontSize: n.name.length > 11 ? 58 : 72, lineHeight: 1 },
            n.name,
          ),
          h('div', { marginTop: 8, fontSize: 28, color: MUTED }, rowGloss(n)),
        ),
      ),
    ),
  );
}

export function tree({ kind, names, count }) {
  const { icon } = load();
  if (kind === 'name') return nameCard(names[0], count, icon);
  if (kind === 'list') return listCard(names, count, icon);
  return pickCard(names, icon);
}

/** Text for the page title and og:title. */
export function title({ kind, names }) {
  const list = names.map((n) => n.name);
  if (kind === 'name') return `We've found our name: ${list[0]}`;
  if (kind === 'list') return `Our baby name shortlist: ${list.join(', ')}`;
  return `Which would you pick? ${list.slice(0, -1).join(', ')} or ${list.at(-1)}`;
}

let wasmReady;
/** Renders a card to PNG bytes. */
export async function renderPng(card) {
  const { default: satori } = await import('satori');
  const { Resvg, initWasm } = await import('@resvg/resvg-wasm');
  wasmReady ??= initWasm(readFileSync(site('node_modules/@resvg/resvg-wasm/index_bg.wasm')));
  await wasmReady;
  const svg = await satori(tree(card), { width: W, height: H, fonts: load().fonts });
  return new Resvg(svg, { fitTo: { mode: 'width', value: W } }).render().asPng();
}
