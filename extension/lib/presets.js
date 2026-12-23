const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

/** Quick choices shown in the popup and in the right-click menu. */
export const PRESETS = [
  { id: '5m', label: '5 min', long: 'In 5 minutes', ms: 5 * MINUTE },
  { id: '15m', label: '15 min', long: 'In 15 minutes', ms: 15 * MINUTE },
  { id: '30m', label: '30 min', long: 'In 30 minutes', ms: 30 * MINUTE },
  { id: '1h', label: '1 hour', long: 'In 1 hour', ms: HOUR },
  { id: '4h', label: '4 hours', long: 'In 4 hours', ms: 4 * HOUR },
  { id: '12h', label: '12 hours', long: 'In 12 hours', ms: 12 * HOUR },
  { id: '24h', label: '24 hours', long: 'In 24 hours', ms: 24 * HOUR },
];

/** The "tomorrow morning" choice; its time comes from settings. */
export const TOMORROW_ID = 'tomorrow';

export const SNOOZE_MS = 15 * MINUTE;

export function presetById(id) {
  return PRESETS.find((p) => p.id === id) ?? null;
}

/** Timestamp for tomorrow (next calendar day) at "HH:MM", local time. */
export function tomorrowAt(time, now = Date.now()) {
  const [h, m] = time.split(':').map(Number);
  const d = new Date(now);
  d.setDate(d.getDate() + 1);
  d.setHours(h, m, 0, 0);
  return d.getTime();
}

/** Short clock label for "HH:MM": "9 AM", "8:30 AM" (or "09:00" in 24-hour locales). */
export function clockLabel(time) {
  const [h, m] = time.split(':').map(Number);
  const d = new Date(2000, 0, 1, h, m);
  const opts = m === 0 ? { hour: 'numeric' } : { hour: 'numeric', minute: '2-digit' };
  return new Intl.DateTimeFormat(undefined, opts).format(d);
}
