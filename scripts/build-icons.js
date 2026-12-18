#!/usr/bin/env node
/**
 * Renders the extension icons (PNG) from scripts/icon.js using Playwright.
 *   node scripts/build-icons.js
 */
import { chromium } from './playwright.js';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { iconSvg } from './icon.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'extension', 'icons');

// Store/listing icon keeps the 16px safe area the Chrome Web Store asks for;
// toolbar sizes fill the canvas so they stay legible.
const SIZES = [
  { size: 16, pad: 0.5, weight: 1.45 },
  { size: 32, pad: 1, weight: 1.2 },
  { size: 48, pad: 4, weight: 1.05 },
  { size: 128, pad: 16, weight: 1 },
];

await mkdir(outDir, { recursive: true });
await writeFile(join(root, 'store', 'icon.svg'), iconSvg({ canvas: 128, pad: 16 }));

const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });
for (const { size, pad, weight } of SIZES) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(
    `<style>html,body{margin:0;background:transparent}</style>${iconSvg({ canvas: size, pad, weight })}`,
  );
  await page.locator('svg').screenshot({ path: join(outDir, `icon-${size}.png`), omitBackground: true });
  console.log(`icons/icon-${size}.png`);
}
await browser.close();
