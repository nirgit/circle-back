<p align="center">
  <img src="extension/icons/icon-128.png" width="96" height="96" alt="Circle Back icon">
</p>

<h1 align="center">Circle Back</h1>

<p align="center"><strong>Come back to any tab, right on time.</strong><br>
A Chrome extension for when you're busy now but don't want to forget that tab later.</p>

<p align="center">
  <img src="store/screenshots/1-schedule.png" width="720" alt="The Circle Back popup with quick time choices and a list of reminders">
</p>

An article worth reading, a Claude chat you haven't finished, a pull request waiting for review — click the Circle Back button, choose when, and get on with your work. When it's time, a small reminder pops up and takes you back in one click.

## Features

- **One-click scheduling** — 5 min, 15 min, 30 min, 1 hour, 4 hours, 12 hours, 24 hours, **Tomorrow at 9 AM**, or **Custom** (any date and time).
- **Optional note** — remember *why* you wanted to come back.
- **A small reminder on screen** when it's due, with:
  - **Switch to Tab** — jumps to the original tab if it's still open, or **Open in New Tab** if you closed it. The reminder is then done and leaves the list.
  - **Snooze 15 min** — reminds you again later.
  - **Dismiss** — closes the reminder but keeps it in your list, so you can get to it whenever you like.
- **Reminder list** in the toolbar popup — click any item to go to its page (it stays in the list), use the **×** button to remove it, or **Clear All** (asks for confirmation first).
- **Settings** — change the "Tomorrow" time (e.g. 8:30 AM) from the ⚙︎ button in the popup, or right-click the toolbar icon → Options.
- **Badge** on the toolbar icon showing how many reminders are due.
- **Right-click menu** — "Remind me about this page" or "…this link", with the quick time choices.
- **Keyboard shortcut** — <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>L</kbd> (<kbd>⌥</kbd>+<kbd>⇧</kbd>+<kbd>L</kbd> on Mac) opens the popup. Change it at `chrome://extensions/shortcuts`.
- **Reliable** — reminders survive browser restarts; anything that came due while Chrome was closed pops up when it starts.
- **Private** — everything stays in your browser. No accounts, no servers, no analytics.
- Light and dark appearance, following Apple's Human Interface Guidelines for type, colour and spacing.

## Install for development

1. Clone this repository.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and choose the `extension/` folder.
4. Pin Circle Back from the puzzle-piece menu so the button is always visible.

No build step is needed: the extension is plain HTML, CSS and JavaScript modules.

## Project layout

```
extension/            The extension itself (this folder is what gets zipped)
  manifest.json       Manifest V3
  background.js       Service worker: alarms, reminder window, badge, context menu
  popup.html/js       Toolbar popup: schedule the current tab, list of reminders
  alert.html/js       The small reminder window shown when a reminder is due
  options.html/js     Settings page ("Tomorrow" time, keyboard shortcut)
  lib/                Shared modules (storage, tabs, time formatting, UI helpers)
  styles/             Design tokens (base.css) and per-page styles
  _locales/en/        Store name and description
scripts/              Icon rendering, store screenshots, packaging
tests/                End-to-end tests that drive the real extension in Chromium
store/                Chrome Web Store listing text, screenshots and promo tiles
```

### How it works

- Reminders are saved in `chrome.storage.local`, and each one gets a `chrome.alarms` alarm. All changes go through the service worker, which applies them one at a time so that simultaneous alarms and clicks never overwrite each other.
- When an alarm fires, the reminder is marked *due* and a small popup window (`alert.html`) opens in the top-right corner of your browser window. If several come due, they stack in the same window.
- To return to a page, Circle Back first looks for the original tab, then any tab showing the same URL, and opens a new tab only if neither is found.
- Chrome can drop alarms across restarts and updates, so on startup the alarms are rebuilt from storage and anything overdue fires at once.

## Development

Requires Node.js 18+ and Playwright's Chromium.

```bash
npm install
```

```bash
npx playwright install chromium
```

| Command | What it does |
| --- | --- |
| `npm test` | Runs the end-to-end tests against the real extension in headless Chromium |
| `npm run icons` | Re-renders `extension/icons/*.png` from `scripts/icon.js` |
| `npm run screenshots` | Re-renders the store screenshots and promo tiles in `store/` |
| `npm run package` | Checks the extension and writes `dist/circle-back-<version>.zip` |

Set `HEADED=1` to watch the tests run in a visible browser.

## Publishing to the Chrome Web Store

1. Bump `version` in `extension/manifest.json`.
2. Run `npm test`, then `npm run package`.
3. In the [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole), upload `dist/circle-back-<version>.zip`.
4. Fill in the listing from [`store/listing.md`](store/listing.md): description, category, the screenshots in `store/screenshots/`, `store/promo-small.png` and `store/promo-marquee.png`.
5. On the **Privacy** tab, paste the single-purpose statement and permission justifications from `store/listing.md`, and link the privacy policy ([`PRIVACY.md`](PRIVACY.md)).

## License

[MIT](LICENSE)
