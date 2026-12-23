/**
 * User preferences, kept on this device in chrome.storage.local
 * (never chrome.storage.sync, so nothing is copied to a Google account).
 */

export const SETTINGS_KEY = 'settings';

export const DEFAULT_SETTINGS = Object.freeze({
  /** Time used by the "Tomorrow" quick choice, as "HH:MM" (24-hour). */
  morningTime: '09:00',
});

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export function isValidTime(value) {
  return typeof value === 'string' && TIME_RE.test(value);
}

export function normalizeSettings(raw) {
  const settings = { ...DEFAULT_SETTINGS };
  if (raw && isValidTime(raw.morningTime)) settings.morningTime = raw.morningTime;
  return settings;
}

export async function loadSettings() {
  const data = await chrome.storage.local.get(SETTINGS_KEY);
  return normalizeSettings(data[SETTINGS_KEY]);
}

export async function saveSettings(patch) {
  const next = normalizeSettings({ ...(await loadSettings()), ...patch });
  await chrome.storage.local.set({ [SETTINGS_KEY]: next });
  return next;
}
