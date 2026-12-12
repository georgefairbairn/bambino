#!/usr/bin/env node
/**
 * Renders the share kit's downloadable files into website/src from the built
 * site: the flyer PDFs (US Letter and A4), the flyer preview and the square
 * social image. Run after `node website/build.mjs`, then build again so
 * public/ picks up the new files. Needs Playwright (not run on Netlify).
 *
 * Usage: node website/build.mjs && node website/kit/render.mjs && node website/build.mjs
 */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const KIT = dirname(fileURLToPath(import.meta.url));
const PUBLIC = join(KIT, '..', 'public');
const SRC = join(KIT, '..', 'src');
const TYPES = { '.html': 'text/html', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.css': 'text/css', '.js': 'text/javascript' };

const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = path.startsWith('/kit/') ? join(KIT, path.slice(5)) : join(PUBLIC, path.endsWith('/') ? `${path}index.html` : path);
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((resolve) => server.listen(0, resolve));
const base = `http://localhost:${server.address().port}`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1100, height: 1400 } });

await page.goto(`${base}/share/flyer/`, { waitUntil: 'networkidle' });
await page.evaluate(() => document.fonts.ready);
for (const format of ['Letter', 'A4']) {
  const out = join(SRC, `bambino-flyer-${format.toLowerCase()}.pdf`);
  await page.pdf({ path: out, format, printBackground: true, preferCSSPageSize: false });
  console.log(`  ${out}`);
}
await page.addStyleTag({ content: '.print-bar{display:none} .sheet{margin:0 !important;box-shadow:none !important}' });
const sheet = page.locator('.sheet');
await page.setViewportSize({ width: 800, height: 1100 });
await sheet.screenshot({ path: join(SRC, 'share-flyer-preview.png'), scale: 'css' });

const square = await browser.newPage({ viewport: { width: 1080, height: 1080 } });
await square.goto(`${base}/kit/square.html`, { waitUntil: 'networkidle' });
await square.evaluate(() => document.fonts.ready);
await square.locator('.square').screenshot({ path: join(SRC, 'share-square.png') });

await browser.close();
server.close();
console.log('Rendered the share kit');
