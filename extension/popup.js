import { PRESETS, clockLabel, tomorrowAt } from './lib/presets.js';
import { DEFAULT_SETTINGS, SETTINGS_KEY, loadSettings } from './lib/settings.js';
import { STORAGE_KEY, loadReminders, sortForDisplay } from './lib/store.js';
import { hostnameOf, isRemindable, sameUrl, urlKey } from './lib/tabs.js';
import { formatRelative, formatWhen, fromInputs, toDateInput, toTimeInput } from './lib/time.js';
import { ICONS, faviconFor, h, pageFaviconUrl, send, svg } from './lib/ui.js';

const $ = (id) => document.getElementById(id);
const HOUR = 60 * 60 * 1000;
const CLOSE_DELAY = 1150;

const state = {
  tab: null,
  reminders: [],
  openUrls: new Set(),
  settings: { ...DEFAULT_SETTINGS },
  busy: false,
};

for (const el of document.querySelectorAll('[data-icon]')) el.append(svg(ICONS[el.dataset.icon]));

/* ------------------------------------------------------------------ */
/* Current page                                                        */
/* ------------------------------------------------------------------ */

async function getTargetTab() {
  // `?tab=<id>` lets the popup be opened for a specific tab (used by tests).
  const param = new URLSearchParams(location.search).get('tab');
  try {
    if (param) return await chrome.tabs.get(Number(param));
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    return tab ?? null;
  } catch {
    return null;
  }
}

function existingReminderForTab() {
  return state.tab ? state.reminders.find((r) => sameUrl(r.url, state.tab.url)) : null;
}

function renderPage() {
  const tab = state.tab;
  const url = tab?.url || tab?.pendingUrl || '';
  const remindable = Boolean(tab) && !tab.incognito && isRemindable(url);

  $('page-title').textContent = tab?.title || hostnameOf(url) || 'New Tab';
  $('page-host').textContent = remindable ? hostnameOf(url) : '';
  const favicon = $('page-favicon');
  if (url) favicon.src = pageFaviconUrl(url, 32);
  else favicon.removeAttribute('src');

  $('schedule').hidden = !remindable;
  $('note').hidden = !remindable;
  $('unavailable').hidden = remindable;
  if (!remindable) {
    $('unavailable-text').textContent = tab?.incognito
      ? 'Reminders aren’t available in Incognito windows.'
      : 'Open a website to set a reminder for it. Circle Back can’t save browser pages like this one.';
  }
  renderPageStatus();
}

function renderPageStatus() {
  const existing = existingReminderForTab();
  const status = $('page-status');
  status.hidden = !existing;
  if (!existing) return;
  $('page-status-text').textContent =
    existing.status === 'due'
      ? `Reminder due ${formatRelative(existing.remindAt)} · pick a new time below`
      : `Reminder set for ${formatWhen(existing.remindAt)}`;
}

/* ------------------------------------------------------------------ */
/* Scheduling                                                          */
/* ------------------------------------------------------------------ */

function splitLabel(label) {
  const [value, ...rest] = label.split(' ');
  return { value, unit: rest.join(' ') };
}

/** A preset tile; `when()` gives the reminder time at the moment of use. */
function presetTile({ label, value, unit, when, id }) {
  const button = h(
    'button',
    {
      class: 'preset',
      type: 'button',
      id,
      'aria-label': label,
      onclick: () => schedule(when(), button),
    },
    h('span', { class: 'preset-value' }, value),
    h('span', { class: 'preset-unit' }, unit),
  );
  const show = () => ($('preview').textContent = `→ ${formatWhen(when())}`);
  button.addEventListener('mouseenter', show);
  button.addEventListener('focus', show);
  button.addEventListener('mouseleave', clearPreview);
  button.addEventListener('blur', clearPreview);
  return button;
}

function renderPresets() {
  const container = $('presets');
  for (const preset of PRESETS) {
    const { value, unit } = splitLabel(preset.label);
    container.append(presetTile({ label: preset.long, value, unit, when: () => Date.now() + preset.ms }));
  }

  container.append(
    presetTile({
      id: 'preset-tomorrow',
      label: `Tomorrow at ${clockLabel(state.settings.morningTime)}`,
      value: clockLabel(state.settings.morningTime),
      unit: 'tomorrow',
      when: () => tomorrowAt(state.settings.morningTime),
    }),
  );

  const custom = h(
    'button',
    {
      class: 'preset preset-custom',
      type: 'button',
      id: 'custom-toggle',
      'aria-expanded': 'false',
      'aria-controls': 'custom',
      onclick: toggleCustom,
    },
    h('span', { class: 'preset-icon' }, svg(ICONS.calendar)),
    h('span', { class: 'preset-unit' }, 'Custom'),
  );
  container.append(custom);
}

function clearPreview() {
  $('preview').textContent = '';
}

function toggleCustom() {
  const panel = $('custom');
  const open = panel.hidden;
  panel.hidden = !open;
  $('custom-toggle').setAttribute('aria-expanded', String(open));
  if (open) {
    if (!$('custom-date').value) {
      // Default: an hour from now, rounded up to the next quarter hour.
      const quarter = 15 * 60 * 1000;
      const ts = Math.ceil((Date.now() + HOUR) / quarter) * quarter;
      $('custom-date').value = toDateInput(ts);
      $('custom-time').value = toTimeInput(ts);
    }
    $('custom-date').min = toDateInput(Date.now());
    updateCustomHint();
    $('custom-date').focus();
  }
}

function customTimestamp() {
  return fromInputs($('custom-date').value, $('custom-time').value);
}

function updateCustomHint() {
  const ts = customTimestamp();
  const hint = $('custom-hint');
  let valid = false;
  if (Number.isNaN(ts)) {
    hint.textContent = 'Choose a date and time';
  } else if (ts <= Date.now() + 30 * 1000) {
    hint.textContent = 'Choose a time in the future';
  } else {
    hint.textContent = `${formatWhen(ts)} · ${formatRelative(ts)}`;
    valid = true;
  }
  hint.classList.toggle('invalid', !valid && !Number.isNaN(ts));
  $('custom-save').disabled = !valid || state.busy;
  return valid;
}

async function schedule(remindAt, sourceButton) {
  if (state.busy || !state.tab) return;
  state.busy = true;
  sourceButton?.setAttribute('aria-pressed', 'true');
  try {
    const { updated } = await send('create', {
      url: state.tab.url,
      title: state.tab.title,
      note: $('note').value,
      tabId: state.tab.id,
      remindAt,
    });
    showHud(updated ? 'Reminder Updated' : 'Reminder Set', formatWhen(remindAt));
    setTimeout(() => window.close(), CLOSE_DELAY);
  } catch (err) {
    state.busy = false;
    sourceButton?.removeAttribute('aria-pressed');
    showError(err.message);
  }
}

function showHud(title, text) {
  $('hud-title').textContent = title;
  $('hud-text').textContent = text;
  $('hud').hidden = false;
  document.body.classList.add('has-hud');
}

let errorTimer;
function showError(message) {
  const el = $('error');
  el.textContent = message;
  el.hidden = false;
  clearTimeout(errorTimer);
  errorTimer = setTimeout(() => (el.hidden = true), 5000);
}

/* ------------------------------------------------------------------ */
/* Reminder list                                                       */
/* ------------------------------------------------------------------ */

function whenText(r, now) {
  if (r.status === 'due') return `Due ${formatRelative(r.remindAt, now)}`;
  return r.remindAt - now < 12 * HOUR ? formatRelative(r.remindAt, now) : formatWhen(r.remindAt, now);
}

function renderList() {
  const now = Date.now();
  const list = $('list');
  const items = sortForDisplay(state.reminders);
  const dueCount = items.filter((r) => r.status === 'due').length;

  $('empty').hidden = items.length > 0;
  $('clear-all').hidden = items.length === 0;
  $('list-count').textContent = items.length ? (dueCount ? `${dueCount} due · ${items.length} total` : `${items.length}`) : '';

  list.replaceChildren(
    ...items.map((r) => {
      const isOpen = state.openUrls.has(urlKey(r.url));
      const action = isOpen ? 'Switch to tab' : 'Open page';
      const host = hostnameOf(r.url);
      return h(
        'li',
        { class: `item ${r.status}`, dataset: { id: r.id } },
        h(
          'button',
          {
            class: 'item-main',
            type: 'button',
            title: `${action} · ${r.status === 'due' ? 'Was due' : 'Reminds you'} ${formatWhen(r.remindAt, now)}`,
            onclick: () => openFromList(r.id),
          },
          h('span', { class: 'item-lead' }, r.status === 'due' && !r.acknowledged ? h('span', { class: 'dot' }) : null, faviconFor(r)),
          h(
            'span',
            { class: 'item-text' },
            h('span', { class: 'item-title' }, r.title),
            h(
              'span',
              { class: 'item-sub' },
              h('span', { class: 'when' }, whenText(r, now)),
              host ? h('span', { 'aria-hidden': 'true' }, '·') : null,
              host ? h('span', { class: 'host' }, host) : null,
            ),
            r.note ? h('span', { class: 'item-note' }, r.note) : null,
          ),
        ),
        h(
          'button',
          {
            class: 'remove',
            type: 'button',
            title: 'Remove',
            'aria-label': `Remove reminder for ${r.title}`,
            onclick: (e) => removeFromList(r.id, e.currentTarget.closest('.item')),
          },
          svg(ICONS.close),
        ),
      );
    }),
  );
}

async function openFromList(id) {
  try {
    await send('open', { id, consume: false });
    window.close();
  } catch (err) {
    showError(err.message);
  }
}

async function removeFromList(id, item) {
  item?.classList.add('leaving');
  try {
    await new Promise((resolve) => setTimeout(resolve, 180));
    await send('remove', { id });
  } catch (err) {
    item?.classList.remove('leaving');
    showError(err.message);
  }
}

/** Ask before removing everything; Cancel is the default button. */
function confirmClearAll() {
  const count = state.reminders.length;
  if (!count) return;
  const dialog = $('confirm-clear');
  $('confirm-text').textContent =
    count === 1
      ? 'Your reminder will be removed. This can’t be undone.'
      : `All ${count} reminders will be removed. This can’t be undone.`;
  dialog.returnValue = '';
  dialog.showModal();
}

async function clearAll() {
  try {
    await send('clearAll');
  } catch (err) {
    showError(err.message);
  }
}

async function refreshOpenUrls() {
  const tabs = await chrome.tabs.query({});
  state.openUrls = new Set(tabs.filter((t) => !t.incognito).map((t) => urlKey(t.url || t.pendingUrl)));
}

async function refresh() {
  state.reminders = await loadReminders();
  renderList();
  renderPageStatus();
}

/* ------------------------------------------------------------------ */
/* Start                                                               */
/* ------------------------------------------------------------------ */

/** Keep the "tomorrow" tile in step with the settings page. */
function updateTomorrowTile() {
  const tile = $('preset-tomorrow');
  if (!tile) return;
  const label = clockLabel(state.settings.morningTime);
  tile.querySelector('.preset-value').textContent = label;
  tile.setAttribute('aria-label', `Tomorrow at ${label}`);
}

async function init() {
  state.settings = await loadSettings();
  renderPresets();
  $('open-settings').addEventListener('click', () => chrome.runtime.openOptionsPage());
  $('custom-date').addEventListener('input', updateCustomHint);
  $('custom-time').addEventListener('input', updateCustomHint);
  $('custom-save').addEventListener('click', () => {
    if (updateCustomHint()) schedule(customTimestamp(), $('custom-toggle'));
  });
  for (const id of ['custom-date', 'custom-time', 'note']) {
    $(id).addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !$('custom').hidden && updateCustomHint()) {
        schedule(customTimestamp(), $('custom-toggle'));
      }
    });
  }

  $('clear-all').addEventListener('click', confirmClearAll);
  const dialog = $('confirm-clear');
  dialog.addEventListener('close', () => {
    if (dialog.returnValue === 'confirm') clearAll();
  });
  // Clicking the dimmed backdrop cancels, like a native sheet.
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) dialog.close('cancel');
  });

  [state.tab, state.reminders] = await Promise.all([getTargetTab(), loadReminders(), refreshOpenUrls()]);
  renderPage();
  const existing = existingReminderForTab();
  if (existing?.note) $('note').value = existing.note;
  renderList();

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes[STORAGE_KEY]) refresh();
    if (area === 'local' && changes[SETTINGS_KEY]) {
      loadSettings().then((settings) => {
        state.settings = settings;
        updateTomorrowTile();
      });
    }
  });
  setInterval(() => {
    renderList();
    renderPageStatus();
    if (!$('custom').hidden) updateCustomHint();
  }, 15 * 1000);
}

init();
