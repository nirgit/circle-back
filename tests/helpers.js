import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '../scripts/playwright.js';

export const EXTENSION_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'extension');

/** A tiny local site so tests don't depend on the network. */
export async function startSite() {
  const server = createServer((req, res) => {
    const name = decodeURIComponent(req.url.slice(1)) || 'home';
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(`<!doctype html><title>Test page: ${name}</title><h1>${name}</h1>`);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  return { url: (path) => `http://127.0.0.1:${port}/${path}`, close: () => server.close() };
}

export async function launch(existingProfile, options = {}) {
  const userDataDir = existingProfile ?? (await mkdtemp(join(tmpdir(), 'circle-back-')));
  const context = await chromium.launchPersistentContext(userDataDir, {
    channel: 'chromium',
    headless: process.env.HEADED ? false : true,
    viewport: { width: 1200, height: 800 },
    ...options,
    args: [`--disable-extensions-except=${EXTENSION_DIR}`, `--load-extension=${EXTENSION_DIR}`],
  });
  let [worker] = context.serviceWorkers();
  worker ??= await context.waitForEvent('serviceworker');
  const extensionId = new URL(worker.url()).host;
  const ext = (path) => `chrome-extension://${extensionId}/${path}`;

  // An extension page used to talk to the service worker like the UI does.
  const control = await context.newPage();
  await control.goto(ext('popup.html'));

  return {
    userDataDir,
    context,
    worker,
    ext,
    control,
    async send(type, payload = {}) {
      return this.control.evaluate(([t, p]) => chrome.runtime.sendMessage({ type: t, ...p }), [type, payload]);
    },
    async reminders() {
      return this.worker.evaluate(async () => (await chrome.storage.local.get('reminders')).reminders ?? []);
    },
    async tabIdFor(url) {
      return this.worker.evaluate(async (u) => (await chrome.tabs.query({})).find((t) => t.url === u)?.id, url);
    },
    async reset() {
      await this.worker.evaluate(async () => {
        await chrome.alarms.clearAll();
        await chrome.storage.local.clear();
      });
      for (const page of context.pages()) {
        if (page.url().includes('alert.html')) await page.close();
      }
    },
    /** Quit the browser, keeping the profile so it can be relaunched. */
    async quit() {
      await context.close();
    },
    async close() {
      await context.close();
      await rm(userDataDir, { recursive: true, force: true });
    },
  };
}

export async function waitFor(fn, { timeout = 10000, interval = 100, message = 'condition' } = {}) {
  const end = Date.now() + timeout;
  let last;
  while (Date.now() < end) {
    last = await fn();
    if (last) return last;
    await new Promise((r) => setTimeout(r, interval));
  }
  throw new Error(`Timed out waiting for ${message}`);
}
