#!/usr/bin/env node
// Renders kit/game/og.html to src/do-we-agree-og.jpg (the game's share image).
// Needs Playwright (preinstalled in Claude's cloud sandbox). Usage: node website/kit/game/og.mjs
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const here = dirname(fileURLToPath(import.meta.url));
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.goto(`file://${join(here, 'og.html')}`);
await page.waitForTimeout(300);
await page.screenshot({
  path: join(here, '..', '..', 'src', 'do-we-agree-og.jpg'),
  type: 'jpeg',
  quality: 88,
});
await browser.close();
