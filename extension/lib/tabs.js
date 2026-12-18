/** Schemes we can reliably reopen later. */
const SUPPORTED_SCHEMES = new Set(['http:', 'https:', 'file:']);

export function isRemindable(url) {
  try {
    return SUPPORTED_SCHEMES.has(new URL(url).protocol);
  } catch {
    return false;
  }
}

/** Normalised form used to decide whether a tab still shows the same page. */
export function urlKey(url) {
  try {
    const u = new URL(url);
    u.hash = '';
    let key = u.href;
    if (key.endsWith('/')) key = key.slice(0, -1);
    return key;
  } catch {
    return url ?? '';
  }
}

export function sameUrl(a, b) {
  return !!a && !!b && urlKey(a) === urlKey(b);
}

export function hostnameOf(url) {
  try {
    const u = new URL(url);
    if (u.protocol === 'file:') return 'Local file';
    return u.hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

/**
 * Find a live tab for a reminder: the original tab if it still shows the
 * page, otherwise any other tab showing the same page.
 */
export async function findTab(reminder) {
  if (reminder.tabId != null) {
    try {
      const tab = await chrome.tabs.get(reminder.tabId);
      if (!tab.incognito && sameUrl(tab.url || tab.pendingUrl, reminder.url)) return tab;
    } catch {
      // Tab no longer exists.
    }
  }
  const tabs = await chrome.tabs.query({});
  return tabs.find((t) => !t.incognito && sameUrl(t.url || t.pendingUrl, reminder.url)) ?? null;
}

async function lastNormalWindow() {
  try {
    const win = await chrome.windows.getLastFocused({ windowTypes: ['normal'] });
    return win && !win.incognito ? win : null;
  } catch {
    return null;
  }
}

/**
 * Bring the reminder's page to the front: switch to its tab if it is still
 * open, otherwise open it in a new tab. Resolves to "switched" or "opened".
 */
export async function focusOrOpen(reminder) {
  const tab = await findTab(reminder);
  if (tab) {
    await chrome.tabs.update(tab.id, { active: true });
    await chrome.windows.update(tab.windowId, { focused: true });
    return { result: 'switched', tabId: tab.id };
  }
  const win = await lastNormalWindow();
  if (win) {
    const created = await chrome.tabs.create({ url: reminder.url, windowId: win.id, active: true });
    await chrome.windows.update(win.id, { focused: true });
    return { result: 'opened', tabId: created.id };
  }
  const created = await chrome.windows.create({ url: reminder.url, type: 'normal', focused: true });
  return { result: 'opened', tabId: created.tabs?.[0]?.id ?? null };
}
