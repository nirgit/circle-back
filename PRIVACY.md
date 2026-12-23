# Privacy Policy

_Last updated: December 23, 2026_

Circle Back is a browser extension that reminds you to return to web pages later. It is designed to work entirely inside your browser.

## What the extension stores

When you create a reminder, Circle Back saves the following **on your device only**, using Chrome's local extension storage (`chrome.storage.local`):

- the page's address (URL) and title,
- the page's small site icon (favicon),
- the note you typed, if any,
- the reminder time and its status (upcoming, due, dismissed),
- your settings (the time used for "Tomorrow").

This information is used only to show your reminders and to take you back to the page. It is removed when you remove the reminder, open it from the reminder window, or uninstall the extension.

## What the extension does not do

- It does **not** send any data to the developer or to any server. The extension makes no network requests of its own.
- It does **not** use analytics, tracking, advertising or third-party services.
- It does **not** read the contents of the pages you visit.
- It does **not** sell, share or transfer any data.
- It does **not** work in Incognito windows, and never stores Incognito pages.

## Permissions

| Permission | Why it is needed |
| --- | --- |
| `tabs` | To read the title and address of the tab you choose to be reminded about, and to find out whether that page is still open so it can switch you back to it instead of opening a duplicate. |
| `alarms` | To schedule each reminder for the time you chose. |
| `storage` | To save your reminders on your device. |
| `contextMenus` | To add "Remind me about this page / link" to the right-click menu. |
| `favicon` | To show each site's icon next to its reminder, from Chrome's own icon cache. |

## Changes

If this policy changes, the updated version will be published in this repository with a new date above.

## Contact

Questions or concerns? Please open an issue in this project's GitHub repository.
