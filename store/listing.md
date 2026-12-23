# Chrome Web Store listing

Copy these into the [Developer Dashboard](https://chrome.google.com/webstore/devconsole) when publishing.

## Store listing tab

**Name** (from `_locales/en/messages.json`)
Circle Back – Tab Reminders

**Summary** (132 characters max, also from `messages.json`)
Busy right now? Get a gentle reminder to come back to any tab later — an article, a pull request, a chat — in one click.

**Category**
Productivity › Workflow & Planning

**Language**
English

**Description**

```
Busy right now, but don't want to forget that tab?

Circle Back reminds you to come back to any page at the right moment — an interesting article, an unfinished AI chat, a pull request waiting for your review, a form you need to finish, or anything else you want to get back to.

ONE CLICK TO SCHEDULE
Click the Circle Back button and choose when: 5 min, 15 min, 30 min, 1 hour, 4 hours, 12 hours, 24 hours, tomorrow morning — or pick an exact date and time. Add an optional note so you remember why. Prefer 8:30 to 9 for "tomorrow morning"? Change it in Settings.

A GENTLE NUDGE, RIGHT ON TIME
When it's time, a small reminder appears on your screen:
• Switch to Tab — jumps straight back to the tab, or reopens the page if you closed it.
• Snooze — reminds you again in 15 minutes.
• Dismiss — hides the reminder but keeps it in your list for later.

ALL YOUR REMINDERS IN ONE PLACE
The popup lists everything that's due and coming up. Click any reminder to go to its page, remove one with a click, or clear them all at once (with a confirmation, so nothing disappears by accident). A badge on the toolbar icon shows how many are due.

MORE WAYS TO SAVE
• Right-click any page or link → "Remind me about this page / link".
• Keyboard shortcut: Alt+Shift+L (⌥⇧L on Mac).

RELIABLE
Reminders survive browser restarts. Anything that came due while Chrome was closed shows up as soon as you open it.

PRIVATE BY DESIGN
Everything stays in your browser. No account, no servers, no analytics, no tracking. Circle Back never reads the contents of your pages.

Clean and simple, with full light and dark mode support.
```

**Graphic assets**

| Asset | File |
| --- | --- |
| Store icon (128×128) | `extension/icons/icon-128.png` |
| Screenshots (1280×800) | `store/screenshots/1-schedule.png`, `2-reminder.png`, `3-custom.png`, `4-dark.png` |
| Small promo tile (440×280) | `store/promo-small.png` |
| Marquee promo tile (1400×560) | `store/promo-marquee.png` |

## Privacy practices tab

**Single purpose**

```
Circle Back lets the user schedule a reminder to return to a browser tab or link at a chosen time, then shows a small reminder that takes them back to that page.
```

**Permission justifications**

| Permission | Justification |
| --- | --- |
| `tabs` | Reads the title and URL of the tab the user chooses to be reminded about, and checks whether that page is still open so the reminder can switch back to the existing tab instead of opening a duplicate. |
| `alarms` | Schedules each reminder to fire at the time the user picked. |
| `storage` | Saves the user's reminders locally on their device. |
| `contextMenus` | Adds "Remind me about this page" and "Remind me about this link" to the right-click menu. |
| `favicon` | Shows each site's icon next to its reminder, using Chrome's local favicon cache. |

**Remote code**: No, I am not using remote code.

**Data usage**: Circle Back stores *web history* (URLs and titles of pages the user explicitly saves) locally only. Tick "Web history" and certify:
- I do not sell or transfer user data to third parties, outside of the approved use cases.
- I do not use or transfer user data for purposes that are unrelated to my item's single purpose.
- I do not use or transfer user data to determine creditworthiness or for lending purposes.

**Privacy policy URL**: must be publicly reachable. If the repository is public: `https://github.com/nirgit/circle-back/blob/main/PRIVACY.md`. If it stays private, publish the text of `PRIVACY.md` somewhere public (e.g. a public GitHub Gist) and use that link.

## Test instructions tab (optional)

```
No account or login is needed.
1. Open any website and click the Circle Back toolbar button.
2. Click "5 min" (or choose Custom and pick a time 1–2 minutes from now).
3. When the time comes, a small reminder window appears with Switch to Tab, Snooze and Dismiss.
4. The toolbar popup lists all reminders; "Clear All" asks for confirmation before removing them.
5. The gear button in the popup opens Settings, where the "Tomorrow" time can be changed.
```

## Distribution tab

- Payments: Free of charge
- Visibility: Public
- Regions: All regions
