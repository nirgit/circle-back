import { SNOOZE_MS } from './lib/presets.js';
import { STORAGE_KEY, loadReminders } from './lib/store.js';
import { findTab, hostnameOf } from './lib/tabs.js';
import { formatDuration, formatRelative } from './lib/time.js';
import { ICONS, faviconFor, h, send, svg } from './lib/ui.js';

const MAX_HEIGHT = 620;
const cardsEl = document.getElementById('cards');
const cards = new Map(); // reminder id -> { el, openButton, eyebrowText }
let reminders = [];
let focusedOnce = false;

const visibleReminders = () =>
  reminders
    .filter((r) => r.status === 'due' && !r.acknowledged)
    .sort((a, b) => (b.firedAt ?? b.remindAt) - (a.firedAt ?? a.remindAt));

function buildCard(r) {
  const eyebrowText = h('span');
  const openButton = h('button', { class: 'btn btn-primary btn-large btn-open', type: 'button' }, 'Switch to Tab');
  const errorText = h('p', { class: 'card-note', role: 'alert', hidden: true });
  const host = hostnameOf(r.url);

  const el = h(
    'li',
    { class: 'card', dataset: { id: r.id } },
    h(
      'div',
      { class: 'card-top' },
      h('div', { class: 'card-icon' }, faviconFor(r)),
      h(
        'div',
        { class: 'card-meta' },
        h('div', { class: 'card-eyebrow' }, svg(ICONS.clock), eyebrowText),
        h('div', { class: 'card-title', title: r.title }, r.title),
        host ? h('div', { class: 'card-host', title: r.url }, host) : null,
      ),
    ),
    r.note ? h('p', { class: 'card-note' }, r.note) : null,
    errorText,
    h(
      'div',
      { class: 'card-actions' },
      openButton,
      h(
        'button',
        { class: 'btn btn-secondary btn-snooze', type: 'button', onclick: () => act(r.id, 'snooze', { ms: SNOOZE_MS }) },
        `Snooze ${formatDuration(SNOOZE_MS)}`,
      ),
      h('button', { class: 'btn btn-secondary btn-dismiss', type: 'button', onclick: () => act(r.id, 'dismiss') }, 'Dismiss'),
    ),
  );
  openButton.addEventListener('click', () => act(r.id, 'open', { consume: true }));
  return { el, openButton, eyebrowText, errorText };
}

async function act(id, type, payload = {}) {
  const card = cards.get(id);
  if (!card || card.el.classList.contains('leaving')) return;
  card.el.classList.add('leaving');
  for (const b of card.el.querySelectorAll('button')) b.disabled = true;
  try {
    await send(type, { id, ...payload });
  } catch (err) {
    card.el.classList.remove('leaving');
    for (const b of card.el.querySelectorAll('button')) b.disabled = false;
    card.errorText.textContent = err.message;
    card.errorText.hidden = false;
    fit();
  }
}

async function updateOpenLabels() {
  await Promise.all(
    visibleReminders().map(async (r) => {
      const card = cards.get(r.id);
      if (!card) return;
      const tab = await findTab(r).catch(() => null);
      card.openButton.textContent = tab ? 'Switch to Tab' : 'Open in New Tab';
    }),
  );
}

function updateTimes() {
  for (const r of visibleReminders()) {
    const card = cards.get(r.id);
    if (card) card.eyebrowText.textContent = `Saved ${formatRelative(r.createdAt)}`;
  }
}

async function render() {
  const list = visibleReminders();
  if (list.length === 0) {
    window.close();
    return;
  }

  const ids = new Set(list.map((r) => r.id));
  for (const [id, card] of cards) {
    if (!ids.has(id)) {
      card.el.remove();
      cards.delete(id);
    }
  }
  // Newest first; existing cards stay put so they don't re-animate.
  for (const r of [...list].reverse()) {
    if (cards.has(r.id)) continue;
    const card = buildCard(r);
    cards.set(r.id, card);
    cardsEl.prepend(card.el);
  }

  document.getElementById('alert-count').textContent = list.length > 1 ? `${list.length} reminders` : '';
  document.title = list.length > 1 ? `(${list.length}) Reminders – Circle Back` : 'Reminder – Circle Back';
  updateTimes();
  await updateOpenLabels();
  await fit();

  if (!focusedOnce) {
    focusedOnce = true;
    cards.get(list[0].id)?.openButton.focus();
  }
}

/** Size the window to its content, so it stays small and tidy. */
async function fit() {
  await new Promise(requestAnimationFrame);
  const content = Math.ceil(document.querySelector('.alert').getBoundingClientRect().height);
  const frame = Math.max(0, window.outerHeight - window.innerHeight);
  const target = Math.min(content, MAX_HEIGHT) + frame;
  if (Math.abs(window.outerHeight - target) <= 2) return;
  try {
    const win = await chrome.windows.getCurrent();
    await chrome.windows.update(win.id, { height: target });
  } catch {
    // Not fatal: the page scrolls if it doesn't fit.
  }
}

async function refresh() {
  reminders = await loadReminders();
  await render();
}

document.addEventListener('keydown', (e) => {
  // Escape closes the window, which dismisses everything it shows.
  if (e.key === 'Escape') window.close();
});

window.addEventListener('focus', updateOpenLabels);

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes[STORAGE_KEY]) refresh();
});

setInterval(updateTimes, 30 * 1000);
refresh();
