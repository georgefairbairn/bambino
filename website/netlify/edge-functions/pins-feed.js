// RSS feed for Pinterest auto-publish (Settings > Bulk create Pins), at /pins.xml.
// Releases the pins in public/pins/manifest.json a few a day from START, so
// Pinterest gets a steady trickle instead of 600 pins at once, and repeats the
// app pin once a week. See website/kit/pins/pins.mjs.

const START = Date.UTC(2026, 11, 16); // 2026-12-16
const PER_DAY = 20;
const FEED_SIZE = 60;
const DAY = 86400000;

const esc = (s) =>
  String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

function item(it, day, guid) {
  const date = new Date(START + day * DAY).toUTCString();
  return `    <item>
      <title>${esc(it.title)}</title>
      <link>${esc(it.link)}</link>
      <description>${esc(it.description)}</description>
      <guid isPermaLink="false">${esc(guid)}</guid>
      <pubDate>${date}</pubDate>
      <enclosure url="${esc(it.image)}" type="image/png" length="0"/>
      <media:content url="${esc(it.image)}" type="image/png" medium="image"/>
    </item>`;
}

export default async (request) => {
  const res = await fetch(new URL('/pins/manifest.json', request.url));
  if (!res.ok) return new Response('No pins yet', { status: 404 });
  const { app, items } = await res.json();
  const today = Math.floor((Date.now() - START) / DAY);
  const out = [];
  if (today >= 0) {
    const released = Math.min(items.length, (today + 1) * PER_DAY);
    for (let i = 0; i < released; i++) out.push([Math.floor(i / PER_DAY), items[i], items[i].id]);
    for (let d = 0; d <= today; d += 7) out.push([d, app, `${app.id}-${d}`]);
  }
  out.sort((a, b) => b[0] - a[0]);
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/">
  <channel>
    <title>Bambino baby names</title>
    <link>https://bambinobaby.xyz/names/</link>
    <description>Baby name meanings, origins and popularity in the US, UK and Australia.</description>
${out
  .slice(0, FEED_SIZE)
  .map(([d, it, guid]) => item(it, d, guid))
  .join('\n')}
  </channel>
</rss>
`;
  return new Response(xml, {
    headers: {
      'content-type': 'application/rss+xml; charset=utf-8',
      'cache-control': 'public, max-age=3600',
    },
  });
};

export const config = { path: '/pins.xml' };
