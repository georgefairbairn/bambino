// Share cards (#625). The app shares links like
//
//   https://bambinobaby.xyz/c/name?n=Theodore&s=1240
//   https://bambinobaby.xyz/c/pick?n=Miles,Arthur,Charlie
//   https://bambinobaby.xyz/c/list?n=Hazel,Clara,Margot&s=23
//
// /c/<kind> is a small page whose Open Graph image is /c/<kind>.png with the
// same query, so chats show the card. Family who tap through land on it and
// can get the app. See kit/card/card.mjs for the designs.
import { parse, renderPng, title } from '../../kit/card/card.mjs';

const SITE = 'https://bambinobaby.xyz';

const esc = (s) =>
  String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

function html(card, query, origin) {
  const t = title(card);
  const image = `${origin}/c/${card.kind}.png?${query}`;
  const names = card.names
    .map((n) =>
      n.page
        ? `<li><a href="/names/${encodeURIComponent(n.name.toLowerCase())}/">${esc(n.name)}</a></li>`
        : `<li><span>${esc(n.name)}</span></li>`,
    )
    .join('');
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(t)}</title>
  <meta name="robots" content="noindex">
  <meta name="description" content="Bambino helps couples choose a baby name together.">
  <meta name="apple-itunes-app" content="app-id=6773164657">
  <meta name="theme-color" content="#34d399">
  <link rel="icon" type="image/png" href="/favicon.png">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="Bambino">
  <meta property="og:title" content="${esc(t)}">
  <meta property="og:description" content="Find a name you both love.">
  <meta property="og:url" content="${esc(`${origin}/c/${card.kind}?${query}`)}">
  <meta property="og:image" content="${esc(image)}">
  <meta property="og:image:width" content="1080">
  <meta property="og:image:height" content="1350">
  <meta property="og:image:alt" content="${esc(t)}">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="stylesheet" href="/styles.css">
  <script src="/stats.js" defer></script>
  <style>
    .card-page{max-width:560px;margin:0 auto;padding:24px 20px 48px}
    .card-page img.card{width:100%;height:auto;border-radius:24px;border:1px solid var(--border)}
    .card-page h1{font-family:var(--font-title);font-size:28px;margin:24px 0 8px}
    .card-page ul{list-style:none;padding:0;margin:0 0 28px;display:flex;flex-wrap:wrap;gap:8px}
    .card-page li a,.card-page li span{display:inline-block;padding:8px 16px;border-radius:999px;background:var(--surface);border:1px solid var(--border-strong);color:var(--ink);text-decoration:none;font-weight:600}
    .card-page .cta{background:var(--mint-wash);border:1px solid var(--border-strong);border-radius:22px;padding:20px 22px}
    .card-page .cta h2{font-family:var(--font-title);font-size:22px;margin:0 0 4px}
    .card-page .cta p{margin:0 0 14px;color:var(--ink-soft)}
  </style>
</head>
<body>
  <header class="site-header"><div class="wrap"><a class="brand" href="/"><img src="/icon.png" alt="" width="36" height="36">bambino</a></div></header>
  <main class="card-page">
    <img class="card" src="${esc(image)}" alt="${esc(t)}" width="1080" height="1350">
    <h1>${card.kind === 'pick' ? 'Which would you pick?' : 'The names'}</h1>
    <ul>${names}</ul>
    <aside class="cta">
      <h2>Find a name you both love.</h2>
      <p>Bambino helps couples choose a baby name together. Swipe through baby names and find matches with your partner.</p>
      <a class="app-store-badge" href="/app"><img src="/app-store-badge.svg" alt="Download on the App Store" width="150" height="50"></a>
    </aside>
  </main>
</body>
</html>`;
}

export default async (req) => {
  const url = new URL(req.url);
  const m = url.pathname.match(/^\/c\/(name|list|pick)(\.png)?\/?$/);
  const card = m && parse(m[1], url.searchParams);
  if (!card) return Response.redirect(`${SITE}/`, 302);
  // Rebuild the query from what passed the checks, so the page only ever
  // repeats names from the pool.
  const query = new URLSearchParams({ n: card.names.map((n) => n.name).join(',') });
  if (card.count) query.set('s', String(card.count));
  const cache = {
    'Cache-Control': 'public, max-age=86400',
    'Netlify-CDN-Cache-Control': 'public, max-age=31536000, immutable',
    'Netlify-Vary': 'query',
  };
  if (m[2]) {
    return new Response(await renderPng(card), {
      headers: { 'Content-Type': 'image/png', ...cache },
    });
  }
  return new Response(html(card, query.toString().replace(/%2C/g, ','), url.origin), {
    headers: { 'Content-Type': 'text/html; charset=utf-8', ...cache },
  });
};

export const config = {
  path: ['/c/name', '/c/list', '/c/pick', '/c/name.png', '/c/list.png', '/c/pick.png'],
};
