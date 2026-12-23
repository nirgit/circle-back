import { PRESETS, SNOOZE_MS, TOMORROW_ID, clockLabel, presetById, tomorrowAt } from './lib/presets.js';
import { SETTINGS_KEY, loadSettings } from './lib/settings.js';
import { STORAGE_KEY, loadReminders, mutate } from './lib/store.js';
import { focusOrOpen, hostnameOf, isRemindable, sameUrl } from './lib/tabs.js';

const ALARM_PREFIX = 'reminder:';
const ALERT_WIDTH = 400;
const ALERT_HEIGHT = 260;
const BADGE_COLOR = '#FF3B30';
const BADGE_OK_COLOR = '#34C759';

const alarmName = (id) => `${ALARM_PREFIX}${id}`;

/* ------------------------------------------------------------------ */
/* Favicons                                                            */
/* ------------------------------------------------------------------ */

function faviconUrl(pageUrl) {
  const u = new URL(chrome.runtime.getURL('/_favicon/'));
  u.searchParams.set('pageUrl', pageUrl);
  u.searchParams.set('size', '32');
  return u.toString();
}

async function fetchAsDataUrl(url) {
  const res = await fetch(url);
  if (!res.ok) return null;
  const buf = new Uint8Array(await res.arrayBuffer());
  let binary = '';
  for (let i = 0; i < buf.length; i += 0x8000) {
    binary += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  }
  return `data:${res.headers.get('content-type') || 'image/png'};base64,${btoa(binary)}`;
}

let defaultFavicon;
/**
 * Keep a copy of the page's favicon with the reminder, so it still shows
 * after the tab is closed. Chrome's generic globe is skipped: the UI draws
 * a letter tile instead, which looks better.
 */
async function captureFavicon(pageUrl) {
  try {
    defaultFavicon ??= await fetchAsDataUrl(faviconUrl('https://circle-back.invalid/'));
    const icon = await fetchAsDataUrl(faviconUrl(pageUrl));
    return icon && icon !== defaultFavicon ? icon : null;
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ */
/* Badge                                                               */
/* ------------------------------------------------------------------ */

let badgeFlashUntil = 0;

async function updateBadge(list) {
  if (Date.now() < badgeFlashUntil) return;
  list ??= await loadReminders();
  const due = list.filter((r) => r.status === 'due').length;
  await chrome.action.setBadgeBackgroundColor({ color: BADGE_COLOR });
  await chrome.action.setBadgeTextColor?.({ color: '#FFFFFF' });
  await chrome.action.setBadgeText({ text: due ? String(due) : '' });
}

async function flashBadge() {
  const duration = 1600;
  badgeFlashUntil = Date.now() + duration;
  await chrome.action.setBadgeBackgroundColor({ color: BADGE_OK_COLOR });
  await chrome.action.setBadgeTextColor?.({ color: '#FFFFFF' });
  await chrome.action.setBadgeText({ text: '✓' });
  setTimeout(() => {
    badgeFlashUntil = 0;
    updateBadge();
  }, duration);
}

/* ------------------------------------------------------------------ */
/* Reminder window                                                     */
/* ------------------------------------------------------------------ */

async function lastNormalWindow() {
  try {
    return await chrome.windows.getLastFocused({ windowTypes: ['normal'] });
  } catch {
    return null;
  }
}

let alertQueue = Promise.resolve();

/** Show (or bring forward) the small reminder window. */
function showAlertWindow() {
  alertQueue = alertQueue.then(async () => {
    const { alertWindowId } = await chrome.storage.session.get('alertWindowId');
    if (alertWindowId != null) {
      try {
        await chrome.windows.update(alertWindowId, { focused: true, drawAttention: true });
        return;
      } catch {
        // The window was closed; open a new one below.
      }
    }

    const options = {
      url: chrome.runtime.getURL('alert.html'),
      type: 'popup',
      width: ALERT_WIDTH,
      height: ALERT_HEIGHT,
      focused: true,
    };
    const anchor = await lastNormalWindow();
    let win;
    if (anchor && anchor.state !== 'minimized' && Number.isFinite(anchor.left)) {
      // Top-right corner of the browser window the user was last in.
      try {
        win = await chrome.windows.create({
          ...options,
          left: Math.max(0, anchor.left + anchor.width - ALERT_WIDTH - 24),
          top: Math.max(0, anchor.top + 84),
        });
      } catch {
        // Chrome rejects positions that are mostly off-screen (e.g. the
        // browser window hangs off a display); fall back to its placement.
      }
    }
    win ??= await chrome.windows.create(options);
    await chrome.storage.session.set({ alertWindowId: win.id });
  }).catch((err) => console.error('Circle Back: could not show reminder', err));
  return alertQueue;
}

chrome.windows.onRemoved.addListener(async (windowId) => {
  const { alertWindowId } = await chrome.storage.session.get('alertWindowId');
  if (windowId !== alertWindowId) return;
  await chrome.storage.session.remove('alertWindowId');
  // Closing the reminder window counts as dismissing what it showed:
  // the reminders stay in the list, but won't pop up again.
  await mutate((list) => {
    for (const r of list) if (r.status === 'due') r.acknowledged = true;
  });
});

/* ------------------------------------------------------------------ */
/* Reminder actions                                                    */
/* ------------------------------------------------------------------ */

async function createReminder({ url, title, note, tabId = null, remindAt }) {
  if (!isRemindable(url)) throw new Error('This page can’t be saved as a reminder.');
  if (!Number.isFinite(remindAt) || remindAt < Date.now() - 5000) {
    throw new Error('Pick a time in the future.');
  }
  const icon = await captureFavicon(url);
  const outcome = await mutate((list) => {
    const existing = list.find((r) => sameUrl(r.url, url));
    const reminder = existing ?? { id: crypto.randomUUID(), createdAt: Date.now() };
    Object.assign(reminder, {
      url,
      title: (title || '').trim() || hostnameOf(url) || url,
      note: note !== undefined ? String(note).trim().slice(0, 280) : (existing?.note ?? ''),
      icon: icon ?? existing?.icon ?? null,
      tabId: tabId ?? existing?.tabId ?? null,
      remindAt,
      status: 'scheduled',
      firedAt: null,
      acknowledged: false,
    });
    if (!existing) list.push(reminder);
    return { reminder, updated: Boolean(existing) };
  });
  await chrome.alarms.create(alarmName(outcome.reminder.id), { when: Math.max(remindAt, Date.now() + 1000) });
  return outcome;
}

async function removeReminder(id) {
  await chrome.alarms.clear(alarmName(id));
  await mutate((list) => {
    const i = list.findIndex((r) => r.id === id);
    if (i !== -1) list.splice(i, 1);
  });
}

async function clearAllReminders() {
  await mutate((list) => {
    list.length = 0;
  });
  const alarms = await chrome.alarms.getAll();
  await Promise.all(alarms.filter((a) => a.name.startsWith(ALARM_PREFIX)).map((a) => chrome.alarms.clear(a.name)));
}

async function findReminder(id) {
  const reminder = (await loadReminders()).find((r) => r.id === id);
  if (!reminder) throw new Error('This reminder no longer exists.');
  return reminder;
}

/**
 * Open a reminder's page. From the reminder window it is then done and
 * removed; from the list it stays until removed by hand.
 */
async function openReminder(id, { consume }) {
  const reminder = await findReminder(id);
  const opened = await focusOrOpen(reminder);
  if (consume) {
    await removeReminder(id);
  } else {
    await mutate((list) => {
      const r = list.find((x) => x.id === id);
      if (!r) return;
      if (r.status === 'due') r.acknowledged = true;
      // Remember the tab we just used, so the next click switches to it.
      if (opened.tabId != null) r.tabId = opened.tabId;
    });
  }
  return opened;
}

async function dismissReminder(id) {
  await mutate((list) => {
    const r = list.find((x) => x.id === id);
    if (r) r.acknowledged = true;
  });
}

async function snoozeReminder(id, ms = SNOOZE_MS) {
  const remindAt = Date.now() + ms;
  await mutate((list) => {
    const r = list.find((x) => x.id === id);
    if (!r) throw new Error('This reminder no longer exists.');
    Object.assign(r, { remindAt, status: 'scheduled', firedAt: null, acknowledged: false });
  });
  await chrome.alarms.create(alarmName(id), { when: remindAt });
}

/** Mark reminders as due and pop up the reminder window. */
async function fire(ids) {
  const now = Date.now();
  const count = await mutate((list) => {
    let n = 0;
    for (const r of list) {
      if (r.status !== 'scheduled') continue;
      if (ids ? ids.includes(r.id) : r.remindAt <= now + 1000) {
        Object.assign(r, { status: 'due', firedAt: now, acknowledged: false });
        n++;
      }
    }
    return n;
  });
  if (count) await showAlertWindow();
}

/**
 * Alarms can be lost when Chrome restarts or the extension updates, so
 * rebuild them from storage, and fire anything that came due meanwhile.
 */
async function reconcile() {
  const list = await loadReminders();
  const now = Date.now();
  const alarms = await chrome.alarms.getAll();
  const alarmNames = new Set(alarms.map((a) => a.name));
  const wanted = new Set();

  for (const r of list) {
    if (r.status !== 'scheduled') continue;
    const name = alarmName(r.id);
    wanted.add(name);
    if (r.remindAt > now && !alarmNames.has(name)) {
      await chrome.alarms.create(name, { when: r.remindAt });
    }
  }
  for (const a of alarms) {
    if (a.name.startsWith(ALARM_PREFIX) && !wanted.has(a.name)) await chrome.alarms.clear(a.name);
  }

  await fire();
  const pending = (await loadReminders()).some((r) => r.status === 'due' && !r.acknowledged);
  if (pending) await showAlertWindow();
  await updateBadge();
}

/* ------------------------------------------------------------------ */
/* Context menu                                                        */
/* ------------------------------------------------------------------ */

const WEB_PATTERNS = ['http://*/*', 'https://*/*', 'file:///*'];

async function buildContextMenus() {
  const { morningTime } = await loadSettings();
  chrome.contextMenus.removeAll(() => {
    const parents = [
      { id: 'page', title: 'Remind me about this page', contexts: ['page'], documentUrlPatterns: WEB_PATTERNS },
      { id: 'link', title: 'Remind me about this link', contexts: ['link'], targetUrlPatterns: WEB_PATTERNS },
    ];
    for (const parent of parents) {
      chrome.contextMenus.create(parent);
      for (const preset of PRESETS) {
        chrome.contextMenus.create({
          id: `${parent.id}:${preset.id}`,
          parentId: parent.id,
          title: preset.long,
          contexts: parent.contexts,
        });
      }
      chrome.contextMenus.create({
        id: `${parent.id}:${TOMORROW_ID}`,
        parentId: parent.id,
        title: `Tomorrow at ${clockLabel(morningTime)}`,
        contexts: parent.contexts,
      });
    }
  });
}

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  const [kind, presetId] = String(info.menuItemId).split(':');
  if (tab?.incognito) return;
  let remindAt;
  if (presetId === TOMORROW_ID) {
    remindAt = tomorrowAt((await loadSettings()).morningTime);
  } else {
    const preset = presetById(presetId);
    if (!preset) return;
    remindAt = Date.now() + preset.ms;
  }
  try {
    if (kind === 'page' && tab) {
      await createReminder({ url: tab.url, title: tab.title, tabId: tab.id, remindAt });
    } else if (kind === 'link' && info.linkUrl) {
      const text = (info.selectionText || '').trim();
      await createReminder({ url: info.linkUrl, title: text || prettyUrl(info.linkUrl), remindAt });
    } else {
      return;
    }
    await flashBadge();
  } catch (err) {
    console.warn('Circle Back:', err.message);
  }
});

function prettyUrl(url) {
  try {
    const u = new URL(url);
    const path = u.pathname === '/' ? '' : decodeURIComponent(u.pathname);
    return `${u.hostname.replace(/^www\./, '')}${path}`;
  } catch {
    return url;
  }
}

/* ------------------------------------------------------------------ */
/* Wiring                                                              */
/* ------------------------------------------------------------------ */

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name.startsWith(ALARM_PREFIX)) fire([alarm.name.slice(ALARM_PREFIX.length)]);
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes[STORAGE_KEY]) updateBadge(changes[STORAGE_KEY].newValue ?? []);
  // Keep the "Tomorrow at …" menu item in step with the settings page.
  if (area === 'local' && changes[SETTINGS_KEY]) buildContextMenus();
});

chrome.runtime.onInstalled.addListener(() => {
  buildContextMenus();
  reconcile();
});

chrome.runtime.onStartup.addListener(() => {
  reconcile();
});

const handlers = {
  create: (msg) => createReminder(msg),
  remove: (msg) => removeReminder(msg.id),
  clearAll: () => clearAllReminders(),
  open: (msg) => openReminder(msg.id, { consume: Boolean(msg.consume) }),
  dismiss: (msg) => dismissReminder(msg.id),
  snooze: (msg) => snoozeReminder(msg.id, msg.ms),
};

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  // Only accept messages from this extension's own pages.
  if (sender.id !== chrome.runtime.id || !msg || !handlers[msg.type]) return false;
  handlers[msg.type](msg)
    .then((result) => sendResponse({ ok: true, result }))
    .catch((err) => sendResponse({ ok: false, error: err?.message || String(err) }));
  return true;
});
