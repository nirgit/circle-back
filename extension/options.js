import { clockLabel, tomorrowAt } from './lib/presets.js';
import { SETTINGS_KEY, isValidTime, loadSettings, saveSettings } from './lib/settings.js';
import { formatWhen } from './lib/time.js';
import { ICONS, svg } from './lib/ui.js';

const $ = (id) => document.getElementById(id);

for (const el of document.querySelectorAll('[data-icon]')) el.append(svg(ICONS[el.dataset.icon]));

const input = $('morning-time');
let stored = null;

function showPreview(time) {
  $('morning-preview').textContent = `“Tomorrow” is currently ${clockLabel(time)} · next: ${formatWhen(tomorrowAt(time))}`;
}

let savedTimer;
function flashSaved() {
  const saved = $('saved');
  saved.hidden = false;
  $('morning-preview').hidden = true;
  clearTimeout(savedTimer);
  savedTimer = setTimeout(() => {
    saved.hidden = true;
    $('morning-preview').hidden = false;
  }, 1600);
}

async function render() {
  stored = await loadSettings();
  if (document.activeElement !== input) input.value = stored.morningTime;
  showPreview(stored.morningTime);
}

input.addEventListener('change', async () => {
  // An emptied field puts the saved time back rather than clearing it.
  if (!isValidTime(input.value)) {
    input.value = stored.morningTime;
    return;
  }
  if (input.value === stored.morningTime) return;
  stored = await saveSettings({ morningTime: input.value });
  showPreview(stored.morningTime);
  flashSaved();
});

async function renderShortcut() {
  const commands = await chrome.commands.getAll();
  const shortcut = commands.find((c) => c.name === '_execute_action')?.shortcut;
  $('shortcut').textContent = shortcut || 'Not set';
}

$('change-shortcut').addEventListener('click', () => chrome.tabs.create({ url: 'chrome://extensions/shortcuts' }));

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes[SETTINGS_KEY]) render();
});

// Pick up a shortcut changed in another tab when coming back here.
window.addEventListener('focus', renderShortcut);

$('version').textContent = `Version ${chrome.runtime.getManifest().version}`;
render();
renderShortcut();
