/**
 * Reminder storage. Every write goes through `mutate`, which serialises
 * read-modify-write cycles so concurrent alarms and clicks never clobber
 * each other. Only the service worker writes; pages read and listen.
 *
 * Reminder shape:
 * {
 *   id: string,
 *   url: string,
 *   title: string,
 *   note: string,
 *   icon: string | null,     // small data: URL of the favicon
 *   tabId: number | null,    // tab it was created from, if any
 *   createdAt: number,
 *   remindAt: number,
 *   status: 'scheduled' | 'due',
 *   firedAt: number | null,
 *   acknowledged: boolean,   // true once dismissed or opened from the list
 * }
 */

export const STORAGE_KEY = 'reminders';

export async function loadReminders() {
  const data = await chrome.storage.local.get(STORAGE_KEY);
  return Array.isArray(data[STORAGE_KEY]) ? data[STORAGE_KEY] : [];
}

let queue = Promise.resolve();

/**
 * Run `fn(list)` against the current reminders; `fn` may change the array
 * in place. The array is saved afterwards and `fn`'s return value resolved.
 */
export function mutate(fn) {
  const run = queue.then(async () => {
    const list = await loadReminders();
    const result = await fn(list);
    await chrome.storage.local.set({ [STORAGE_KEY]: list });
    return result;
  });
  queue = run.catch(() => {});
  return run;
}

/** Sort for display: due first (newest first), then upcoming (soonest first). */
export function sortForDisplay(list) {
  const due = list.filter((r) => r.status === 'due').sort((a, b) => (b.firedAt ?? b.remindAt) - (a.firedAt ?? a.remindAt));
  const upcoming = list.filter((r) => r.status !== 'due').sort((a, b) => a.remindAt - b.remindAt);
  return [...due, ...upcoming];
}
