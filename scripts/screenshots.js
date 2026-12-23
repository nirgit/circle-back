#!/usr/bin/env node
/**
 * Renders the popup and reminder window with sample data, then composes
 * Chrome Web Store assets into store/:
 *   store/screenshots/*.png  (1280×800)
 *   store/promo-small.png    (440×280)
 *   store/promo-marquee.png  (1400×560)
 *
 *   node scripts/screenshots.js
 */
import { mkdir, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch } from '../tests/helpers.js';
import { iconSvg } from './icon.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const storeDir = join(root, 'store');
const rawDir = join(storeDir, 'raw');
const MINUTE = 60 * 1000;

/** Fictional sample sites, each with a simple generated favicon. */
const SITES = {
  'journal.example.com': { color: '#1D1D1F', glyph: 'J', title: 'Designing for calm: notes on interface restraint' },
  'code.example.dev': { color: '#6E40C9', glyph: '‹›', title: 'Add retry logic to the webhook dispatcher · Pull Request #482' },
  'chat.example.ai': { color: '#D97757', glyph: '✳', title: 'Brainstorm: onboarding email sequence' },
  'longreads.example.org': { color: '#C8102E', glyph: 'L', title: 'The quiet power of slow mornings' },
  'travel.example.net': { color: '#0A84FF', glyph: '✈', title: 'Check in for flight 214 to Lisbon' },
};

function faviconSvg({ color, glyph }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="${color}"/><text x="16" y="22" font-family="-apple-system,Helvetica,Arial,sans-serif" font-size="${glyph.length > 1 ? 13 : 17}" font-weight="700" fill="#fff" text-anchor="middle">${glyph}</text></svg>`;
}

const SAMPLE = [
  { host: 'code.example.dev', path: 'acme/api/pull/482', note: 'Review before Friday’s release', due: -4 * MINUTE, fresh: true },
  { host: 'chat.example.ai', path: 'chat/onboarding', note: '', due: -42 * MINUTE },
  { host: 'longreads.example.org', path: 'slow-mornings', note: 'Save for the weekend', due: 3 * 60 * MINUTE },
  { host: 'travel.example.net', path: 'trips/214/check-in', note: '', due: 'tomorrow9' },
];

async function main() {
  await mkdir(join(storeDir, 'screenshots'), { recursive: true });
  await mkdir(rawDir, { recursive: true });

  for (const scheme of ['light', 'dark']) {
    const app = await launch(undefined, { deviceScaleFactor: 2 });
    await app.context.route(/https:\/\/[a-z.]+\.example\.[a-z]+\/.*/, (route) => {
      const url = new URL(route.request().url());
      const site = SITES[url.hostname];
      if (url.pathname === '/favicon.svg') {
        return route.fulfill({ contentType: 'image/svg+xml', body: faviconSvg(site) });
      }
      return route.fulfill({
        contentType: 'text/html',
        body: `<!doctype html><title>${site.title}</title><link rel="icon" href="/favicon.svg"><h1>${site.title}</h1>`,
      });
    });

    // Visit each sample page so Chrome caches its favicon, then save reminders.
    const tabs = {};
    for (const host of Object.keys(SITES)) {
      const page = await app.context.newPage();
      const path = SAMPLE.find((s) => s.host === host)?.path ?? 'essays/designing-for-calm';
      await page.goto(`https://${host}/${path}`);
      await page.waitForTimeout(400);
      tabs[host] = { page, url: page.url(), id: await app.tabIdFor(page.url()) };
    }
    for (const s of SAMPLE) {
      const t = tabs[s.host];
      const tomorrow9 = new Date(Date.now() + 24 * 60 * MINUTE);
      tomorrow9.setHours(9, 0, 0, 0);
      const remindAt = s.due === 'tomorrow9' ? tomorrow9.getTime() : Date.now() + Math.max(s.due, MINUTE);
      const res = await app.send('create', { url: t.url, title: SITES[s.host].title, note: s.note, tabId: t.id, remindAt });
      if (!res.ok) throw new Error(res.error);
    }
    // Mark the overdue ones as due without waiting for their alarms.
    await app.worker.evaluate(
      async (sample) => {
        const { reminders } = await chrome.storage.local.get('reminders');
        for (const r of reminders) {
          const s = sample.find((x) => r.url.includes(x.path));
          if (typeof s.due === 'number' && s.due < 0) {
            r.remindAt = Date.now() + s.due;
            r.firedAt = r.remindAt;
            r.createdAt = r.remindAt - 50 * 60 * 1000;
            r.status = 'due';
            r.acknowledged = !s.fresh;
          }
        }
        await chrome.storage.local.set({ reminders });
      },
      SAMPLE.map(({ path, due, fresh }) => ({ path, due, fresh })),
    );

    // Popup, for the article tab.
    const popup = await app.context.newPage();
    await popup.emulateMedia({ colorScheme: scheme });
    await popup.setViewportSize({ width: 360, height: 600 });
    await popup.goto(app.ext(`popup.html?tab=${tabs['journal.example.com'].id}`));
    await popup.locator('.item').first().waitFor();
    await popup.hover('.preset:nth-child(4)');
    await popup.waitForTimeout(300);
    await popup.setViewportSize({ width: 360, height: await contentHeight(popup, '.popup') });
    await shoot(popup, join(rawDir, `popup-${scheme}.png`));

    // Popup with the custom date & time panel open.
    await popup.mouse.move(0, 0);
    await popup.click('#custom-toggle');
    await popup.waitForTimeout(300);
    await popup.setViewportSize({ width: 360, height: await contentHeight(popup, '.popup') });
    await shoot(popup, join(rawDir, `popup-custom-${scheme}.png`));
    await popup.close();

    // Reminder window, as an ordinary page of the same size.
    const alert = await app.context.newPage();
    await alert.emulateMedia({ colorScheme: scheme });
    await alert.setViewportSize({ width: 400, height: 600 });
    await alert.goto(app.ext('alert.html'));
    await alert.locator('.card').first().waitFor();
    await alert.waitForTimeout(600);
    await alert.setViewportSize({ width: 400, height: await contentHeight(alert, '.alert') });
    await alert.mouse.move(0, 0);
    await alert.evaluate(() => document.activeElement?.blur());
    await shoot(alert, join(rawDir, `alert-${scheme}.png`));
    await alert.close();
    await app.close();
  }

  await compose();
}

const contentHeight = (page, selector) =>
  page.evaluate((sel) => Math.ceil(document.querySelector(sel).getBoundingClientRect().height), selector);

async function shoot(page, path) {
  await page.waitForTimeout(150);
  await page.screenshot({ path });
  console.log(path.replace(root + '/', ''));
}

const dataUrl = async (file) => `data:image/png;base64,${(await readFile(file)).toString('base64')}`;

async function compose() {
  const { chromium } = await import('./playwright.js');
  const browser = await chromium.launch();
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  const icon = `data:image/svg+xml;base64,${Buffer.from(iconSvg({ canvas: 256, pad: 0 })).toString('base64')}`;
  const img = {};
  for (const name of ['popup-light', 'popup-dark', 'popup-custom-light', 'alert-light', 'alert-dark']) {
    img[name] = await dataUrl(join(rawDir, `${name}.png`));
  }

  const css = `
    *{box-sizing:border-box;margin:0}
    body{font-family:-apple-system,BlinkMacSystemFont,'SF Pro Display','Helvetica Neue','Inter','Segoe UI',Roboto,sans-serif;-webkit-font-smoothing:antialiased}
    .frame{position:relative;width:1280px;height:800px;overflow:hidden;display:flex;align-items:center;gap:72px;padding:0 96px}
    .light{background:radial-gradient(1200px 700px at 85% 20%,#dbeaff 0,#f5f7fb 55%,#eef1f6 100%);color:#1d1d1f}
    .dark{background:radial-gradient(1200px 700px at 85% 20%,#1b2c4a 0,#111317 60%,#0b0c0e 100%);color:#f5f5f7}
    .copy{flex:1;min-width:0}
    .brand{display:flex;align-items:center;gap:12px;font-size:20px;font-weight:600;letter-spacing:-.2px;margin-bottom:28px;opacity:.85}
    .brand img{width:40px;height:40px}
    h1{font-size:58px;line-height:1.05;letter-spacing:-1.6px;font-weight:700;margin-bottom:22px}
    p{font-size:22px;line-height:1.4;letter-spacing:-.2px;opacity:.62;max-width:470px}
    .shot{flex:none;border-radius:18px;box-shadow:0 30px 80px rgba(0,30,80,.22),0 2px 8px rgba(0,0,0,.08)}
    .dark .shot{box-shadow:0 30px 80px rgba(0,0,0,.6),0 0 0 1px rgba(255,255,255,.08)}
    .accent{color:#007aff}.dark .accent{color:#0a84ff}
  `;
  const frame = (theme, shotSrc, shotWidth, title, text) => `
    <style>${css}</style>
    <div class="frame ${theme}">
      <div class="copy">
        <div class="brand"><img src="${icon}">Circle Back</div>
        <h1>${title}</h1>
        <p>${text}</p>
      </div>
      <img class="shot" src="${shotSrc}" style="max-width:${shotWidth}px;max-height:740px;width:auto;height:auto">
    </div>`;

  const shots = [
    ['1-schedule', frame('light', img['popup-light'], 380, 'Busy now?<br><span class="accent">Circle back</span> later.', 'Pick 5 minutes, 4 hours or tomorrow — one click and the tab is off your mind until it matters.')],
    ['2-reminder', frame('light', img['alert-light'], 420, 'A gentle nudge,<br>right on time.', 'A small reminder appears when it’s time. Switch straight back to the tab — or reopen it if you closed it.')],
    ['3-custom', frame('light', img['popup-custom-light'], 380, 'Any day.<br>Any time.', 'Need it next Tuesday at 9? Choose an exact date and time, and add a note so you remember why.')],
    ['4-dark', frame('dark', img['popup-dark'], 380, 'Looks right at home<br>in Dark Mode.', 'Designed to feel native, with clean type, system colours and full light and dark appearance support.')],
  ];
  for (const [name, html] of shots) {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.setContent(html);
    await page.waitForLoadState('load');
    await page.screenshot({ path: join(storeDir, 'screenshots', `${name}.png`) });
    console.log(`store/screenshots/${name}.png`);
  }

  const promo = (w, h, iconSize, titleSize, tagSize) => `
    <style>${css}
      .promo{width:${w}px;height:${h}px;display:flex;align-items:center;justify-content:center;gap:${Math.round(iconSize * 0.3)}px;
        background:linear-gradient(160deg,#4fa8ff 0%,#0a6cff 55%,#0050d0 100%);color:#fff}
      .promo img{width:${iconSize}px;height:${iconSize}px;filter:drop-shadow(0 10px 24px rgba(0,0,40,.25))}
      .promo h2{font-size:${titleSize}px;letter-spacing:-.04em;font-weight:700;line-height:1}
      .promo span{display:block;margin-top:${Math.round(tagSize * 0.5)}px;font-size:${tagSize}px;font-weight:500;opacity:.85;letter-spacing:-.01em}
    </style>
    <div class="promo"><img src="${icon}"><div><h2>Circle Back</h2><span>Come back to any tab, right on time.</span></div></div>`;
  for (const [name, w, hgt, args] of [
    ['promo-small', 440, 280, [96, 38, 15]],
    ['promo-marquee', 1400, 560, [200, 96, 34]],
  ]) {
    await page.setViewportSize({ width: w, height: hgt });
    await page.setContent(promo(w, hgt, ...args));
    await page.screenshot({ path: join(storeDir, `${name}.png`) });
    console.log(`store/${name}.png`);
  }
  await browser.close();
}

await main();
