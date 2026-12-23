import assert from 'node:assert/strict';
import { after, afterEach, before, describe, test } from 'node:test';
import { launch, startSite, waitFor } from './helpers.js';

const MINUTE = 60 * 1000;

describe('Circle Back', { timeout: 120000 }, () => {
  let app;
  let site;

  before(async () => {
    site = await startSite();
    app = await launch();
  });

  after(async () => {
    await app?.close();
    site?.close();
  });

  afterEach(async () => {
    await app.reset();
  });

  async function openSitePage(name) {
    const page = await app.context.newPage();
    await page.goto(site.url(name));
    const tabId = await app.tabIdFor(site.url(name));
    return { page, tabId, url: site.url(name) };
  }

  async function nextAlert(trigger) {
    const alertPage = app.context.waitForEvent('page', {
      predicate: (p) => p.url().includes('alert.html'),
      timeout: 15000,
    });
    await trigger();
    const page = await alertPage;
    await page.waitForSelector('.card');
    return page;
  }

  async function fireSoon(page) {
    return app.send('create', { url: page.url, title: `Test page: ${page.url}`, tabId: page.tabId, remindAt: Date.now() + 1000 });
  }

  test('popup schedules a reminder for the current tab with a preset', async () => {
    const target = await openSitePage('article');
    const popup = await app.context.newPage();
    await popup.goto(app.ext(`popup.html?tab=${target.tabId}`));

    await assert.doesNotReject(popup.getByText('Test page: article').waitFor());
    assert.equal(await popup.locator('.preset').count(), 9, '7 presets + tomorrow + custom');

    await popup.fill('#note', 'Read after standup');
    const before = Date.now();
    await popup.getByRole('button', { name: 'In 15 minutes' }).click();
    await popup.locator('#hud-title').waitFor();

    const [r] = await app.reminders();
    assert.equal(r.url, target.url);
    assert.equal(r.title, 'Test page: article');
    assert.equal(r.note, 'Read after standup');
    assert.equal(r.tabId, target.tabId);
    assert.equal(r.status, 'scheduled');
    assert.ok(Math.abs(r.remindAt - (before + 15 * MINUTE)) < 5000);

    const alarm = await app.worker.evaluate((id) => chrome.alarms.get(`reminder:${id}`), r.id);
    assert.ok(alarm, 'an alarm was created');
    assert.equal(alarm.scheduledTime, r.remindAt);

    // Scheduling the same page again updates the reminder rather than duplicating it.
    await app.send('create', { url: target.url, title: 'x', tabId: target.tabId, remindAt: Date.now() + 60 * MINUTE });
    assert.equal((await app.reminders()).length, 1);
    await popup.close();
    await target.page.close();
  });

  test('custom date and time validates and schedules', async () => {
    const target = await openSitePage('custom');
    const popup = await app.context.newPage();
    await popup.goto(app.ext(`popup.html?tab=${target.tabId}`));
    await popup.getByRole('button', { name: 'Custom' }).click();
    assert.equal(await popup.locator('#custom').isVisible(), true);

    // A time in the past is refused.
    const past = new Date(Date.now() - 2 * 60 * MINUTE);
    const pad = (n) => String(n).padStart(2, '0');
    await popup.fill('#custom-date', `${past.getFullYear()}-${pad(past.getMonth() + 1)}-${pad(past.getDate())}`);
    await popup.fill('#custom-time', `${pad(past.getHours())}:${pad(past.getMinutes())}`);
    assert.equal(await popup.locator('#custom-save').isDisabled(), true);

    const future = new Date(Date.now() + 3 * 24 * 60 * MINUTE);
    future.setHours(9, 30, 0, 0);
    await popup.fill('#custom-date', `${future.getFullYear()}-${pad(future.getMonth() + 1)}-${pad(future.getDate())}`);
    await popup.fill('#custom-time', '09:30');
    await popup.click('#custom-save');
    await popup.locator('#hud-title').waitFor();

    const [r] = await app.reminders();
    assert.equal(r.remindAt, future.getTime());
    await popup.close();
    await target.page.close();
  });

  test('"Tomorrow" schedules the next day at 9 AM, and the time can be changed in Settings', async () => {
    const tomorrowAt = (h, m) => {
      const d = new Date();
      d.setDate(d.getDate() + 1);
      d.setHours(h, m, 0, 0);
      return d.getTime();
    };
    const target = await openSitePage('tomorrow');
    const popup = await app.context.newPage();
    await popup.goto(app.ext(`popup.html?tab=${target.tabId}`));
    const tile = popup.locator('#preset-tomorrow');
    assert.equal(await tile.getAttribute('aria-label'), 'Tomorrow at 9 AM');
    assert.equal(await tile.locator('.preset-unit').textContent(), 'tomorrow');

    await tile.click();
    await popup.locator('#hud-title').waitFor();
    assert.equal((await app.reminders())[0].remindAt, tomorrowAt(9, 0));

    // Change the morning time on the Settings page.
    const settings = await app.context.newPage();
    await settings.goto(app.ext('options.html'));
    const input = settings.locator('#morning-time');
    assert.equal(await input.inputValue(), '09:00');
    await input.fill('08:30');
    await input.dispatchEvent('change');
    await settings.locator('#saved').waitFor();
    const stored = await app.worker.evaluate(async () => (await chrome.storage.local.get('settings')).settings);
    assert.deepEqual(stored, { morningTime: '08:30' });

    // An emptied field doesn't wipe the setting.
    await input.fill('');
    await input.dispatchEvent('change');
    assert.equal(await input.inputValue(), '08:30');

    // An open popup follows the new setting, and uses it when scheduling.
    const popup2 = await app.context.newPage();
    await popup2.goto(app.ext(`popup.html?tab=${target.tabId}`));
    const tile2 = popup2.locator('#preset-tomorrow');
    await waitFor(async () => (await tile2.getAttribute('aria-label')) === 'Tomorrow at 8:30 AM', { message: 'tile label' });
    await tile2.click();
    await popup2.locator('#hud-title').waitFor();
    assert.equal((await app.reminders())[0].remindAt, tomorrowAt(8, 30));

    for (const p of [popup, popup2, settings, target.page]) await p.close();
    await app.worker.evaluate(() => chrome.storage.local.remove('settings'));
  });

  test('pages that cannot be reopened are not offered', async () => {
    const page = await app.context.newPage();
    await page.goto('chrome://version');
    const tabId = await app.worker.evaluate(async () => (await chrome.tabs.query({})).find((t) => t.url.startsWith('chrome://version'))?.id);
    const popup = await app.context.newPage();
    await popup.goto(app.ext(`popup.html?tab=${tabId}`));
    await popup.locator('#unavailable').waitFor();
    assert.equal(await popup.locator('#schedule').isHidden(), true);
    const res = await app.send('create', { url: 'chrome://version', title: 'x', remindAt: Date.now() + MINUTE });
    assert.equal(res.ok, false);
    await popup.close();
    await page.close();
  });

  test('a due reminder pops up and "Switch to Tab" focuses the original tab and clears it', async () => {
    const target = await openSitePage('pull-request');
    const other = await openSitePage('elsewhere');
    await other.page.bringToFront();

    const alert = await nextAlert(() => fireSoon(target));
    const open = alert.locator('.btn-open');
    await waitFor(async () => (await open.textContent()) === 'Switch to Tab', { message: 'switch label' });
    assert.equal(await alert.locator('.card-title').textContent(), `Test page: ${target.url}`);
    assert.equal(await app.worker.evaluate(() => chrome.action.getBadgeText({})), '1');

    const closed = alert.waitForEvent('close');
    await open.click();
    await closed;

    assert.equal((await app.reminders()).length, 0, 'reminder removed after opening');
    const active = await app.worker.evaluate((id) => chrome.tabs.get(id).then((t) => t.active), target.tabId);
    assert.equal(active, true);
    const tabCount = (await app.worker.evaluate(() => chrome.tabs.query({}))).filter((t) => t.url === target.url).length;
    assert.equal(tabCount, 1, 'no duplicate tab was opened');
    assert.equal(await app.worker.evaluate(() => chrome.action.getBadgeText({})), '');
    await other.page.close();
    await target.page.close();
  });

  test('if the tab was closed, the reminder reopens the page in a new tab', async () => {
    const target = await openSitePage('closed-article');
    await target.page.close();

    const alert = await nextAlert(() => fireSoon(target));
    const open = alert.locator('.btn-open');
    await waitFor(async () => (await open.textContent()) === 'Open in New Tab', { message: 'open label' });

    const newPage = app.context.waitForEvent('page', { predicate: (p) => p.url() === target.url });
    await open.click();
    await newPage;
    assert.equal((await app.reminders()).length, 0);
  });

  test('dismiss keeps the reminder in the list; the list opens it without removing it', async () => {
    const target = await openSitePage('dismissed');
    const alert = await nextAlert(() => fireSoon(target));
    const closed = alert.waitForEvent('close');
    await alert.getByRole('button', { name: 'Dismiss' }).click();
    await closed;

    let [r] = await app.reminders();
    assert.equal(r.status, 'due');
    assert.equal(r.acknowledged, true);

    // Open from the list: switches to the tab, keeps the reminder.
    const other = await openSitePage('other');
    await other.page.bringToFront();
    const popup = await app.context.newPage();
    await popup.goto(app.ext(`popup.html?tab=${other.tabId}`));
    const item = popup.locator('.item');
    await item.waitFor();
    assert.match(await item.locator('.when').textContent(), /^Due /);
    await item.locator('.item-main').click();
    await waitFor(() => app.worker.evaluate((id) => chrome.tabs.get(id).then((t) => t.active), target.tabId), {
      message: 'tab activated',
    });
    assert.equal((await app.reminders()).length, 1, 'still listed after opening from the list');

    // The remove button deletes it.
    const popup2 = await app.context.newPage();
    await popup2.goto(app.ext(`popup.html?tab=${other.tabId}`));
    await popup2.getByRole('button', { name: /Remove reminder/ }).click();
    await waitFor(async () => (await app.reminders()).length === 0, { message: 'removed' });
    await popup2.locator('#empty').waitFor();
    [r] = await app.reminders();
    assert.equal(r, undefined);
    for (const p of [popup, popup2, other.page, target.page]) if (!p.isClosed()) await p.close();
  });

  test('snooze reschedules the reminder 15 minutes out', async () => {
    const target = await openSitePage('snoozed');
    const alert = await nextAlert(() => fireSoon(target));
    const closed = alert.waitForEvent('close');
    const before = Date.now();
    await alert.getByRole('button', { name: /Snooze/ }).click();
    await closed;
    const [r] = await app.reminders();
    assert.equal(r.status, 'scheduled');
    assert.ok(Math.abs(r.remindAt - (before + 15 * MINUTE)) < 5000);
    await target.page.close();
  });

  test('several reminders share one window, and closing it dismisses them', async () => {
    const a = await openSitePage('one');
    const b = await openSitePage('two');
    const alert = await nextAlert(async () => {
      await fireSoon(a);
      await fireSoon(b);
    });
    await waitFor(async () => (await alert.locator('.card').count()) === 2, { message: 'two cards' });
    const alertPages = app.context.pages().filter((p) => p.url().includes('alert.html'));
    assert.equal(alertPages.length, 1, 'only one reminder window');

    await alert.close();
    await waitFor(async () => (await app.reminders()).every((r) => r.acknowledged), { message: 'acknowledged' });
    assert.equal(await app.worker.evaluate(() => chrome.action.getBadgeText({})), '2');
    await a.page.close();
    await b.page.close();
  });

  test('"Clear All" asks first, and only removes everything once confirmed', async () => {
    const a = await openSitePage('clear-one');
    const b = await openSitePage('clear-two');
    await app.send('create', { url: a.url, title: 'one', tabId: a.tabId, remindAt: Date.now() + 10 * MINUTE });
    await app.send('create', { url: b.url, title: 'two', tabId: b.tabId, remindAt: Date.now() + 20 * MINUTE });

    const popup = await app.context.newPage();
    await popup.goto(app.ext(`popup.html?tab=${a.tabId}`));
    const clearButton = popup.getByRole('button', { name: 'Clear All' });
    const dialog = popup.getByRole('dialog', { name: 'Clear All Reminders?' });

    // Cancel keeps everything; it is also the focused (default) button.
    await clearButton.click();
    await dialog.waitFor();
    assert.match(await dialog.textContent(), /All 2 reminders will be removed\. This can’t be undone\./);
    assert.equal(await popup.evaluate(() => document.activeElement.textContent), 'Cancel');
    await popup.keyboard.press('Enter');
    await dialog.waitFor({ state: 'hidden' });
    assert.equal((await app.reminders()).length, 2);

    // Escape cancels too.
    await clearButton.click();
    await dialog.waitFor();
    await popup.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    assert.equal((await app.reminders()).length, 2);

    // Confirming removes all reminders and their alarms.
    await clearButton.click();
    await dialog.getByRole('button', { name: 'Clear All' }).click();
    await waitFor(async () => (await app.reminders()).length === 0, { message: 'all cleared' });
    assert.equal((await app.worker.evaluate(() => chrome.alarms.getAll())).length, 0);
    await popup.locator('#empty').waitFor();
    assert.equal(await clearButton.isHidden(), true, 'button hidden when the list is empty');
    for (const p of [popup, a.page, b.page]) await p.close();
  });

  test('reminders are rebuilt after a restart, and missed ones fire', async () => {
    const target = await openSitePage('restart');
    await app.send('create', { url: target.url, title: 'later', remindAt: Date.now() + 60 * MINUTE });
    // Simulate Chrome dropping alarms, and a reminder that came due while closed.
    await app.worker.evaluate(async (url) => {
      await chrome.alarms.clearAll();
      const { reminders } = await chrome.storage.local.get('reminders');
      reminders.push({
        id: 'missed',
        url: `${url}?missed`,
        title: 'Missed while closed',
        note: '',
        icon: null,
        tabId: null,
        createdAt: Date.now() - 120 * 60 * 1000,
        remindAt: Date.now() - 60 * 60 * 1000,
        status: 'scheduled',
        firedAt: null,
        acknowledged: false,
      });
      await chrome.storage.local.set({ reminders });
    }, target.url);

    // Quit and relaunch Chrome on the same profile: onStartup reconciles.
    await app.quit();
    app = await launch(app.userDataDir);
    const alert = await waitFor(() => app.context.pages().find((p) => p.url().includes('alert.html')), {
      message: 'reminder window after restart',
    });
    await alert.waitForSelector('.card');
    assert.equal(await alert.locator('.card-title').textContent(), 'Missed while closed');
    const alarms = await app.worker.evaluate(() => chrome.alarms.getAll());
    assert.equal(alarms.length, 1, 'alarm for the future reminder was restored');
    const reminders = await app.reminders();
    assert.deepEqual(reminders.map((r) => r.status).sort(), ['due', 'scheduled']);
  });
});
