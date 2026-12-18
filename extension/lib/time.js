const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const timeFmt = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
const weekdayFmt = new Intl.DateTimeFormat(undefined, { weekday: 'short' });
const dateFmt = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });
const dateYearFmt = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

function startOfDay(ts) {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** "3:45 PM", "Tomorrow, 9:00 AM", "Fri, 9:00 AM", "Dec 24, 9:00 AM". */
export function formatWhen(ts, now = Date.now()) {
  const days = Math.round((startOfDay(ts) - startOfDay(now)) / DAY);
  const time = timeFmt.format(ts);
  if (days === 0) return time;
  if (days === 1) return `Tomorrow, ${time}`;
  if (days === -1) return `Yesterday, ${time}`;
  if (days > 1 && days < 7) return `${weekdayFmt.format(ts)}, ${time}`;
  const sameYear = new Date(ts).getFullYear() === new Date(now).getFullYear();
  return `${(sameYear ? dateFmt : dateYearFmt).format(ts)}, ${time}`;
}

/** Compact duration: "12 min", "3 hr", "2 hr 30 min", "3 days". */
export function formatDuration(ms) {
  const abs = Math.abs(ms);
  if (abs < 45 * 1000) return 'less than a minute';
  if (abs < HOUR) return `${Math.max(1, Math.round(abs / MINUTE))} min`;
  if (abs < DAY) {
    const h = Math.floor(abs / HOUR);
    const m = Math.round((abs - h * HOUR) / MINUTE);
    if (m === 0 || m === 60) return `${m === 60 ? h + 1 : h} hr`;
    return h < 4 ? `${h} hr ${m} min` : `${Math.round(abs / HOUR)} hr`;
  }
  const d = Math.round(abs / DAY);
  return `${d} day${d === 1 ? '' : 's'}`;
}

/** "in 12 min" / "12 min ago" / "just now". */
export function formatRelative(ts, now = Date.now()) {
  const diff = ts - now;
  if (Math.abs(diff) < 45 * 1000) return diff >= 0 ? 'in under a minute' : 'just now';
  return diff > 0 ? `in ${formatDuration(diff)}` : `${formatDuration(diff)} ago`;
}

/** Value for <input type="date"> in local time. */
export function toDateInput(ts) {
  const d = new Date(ts);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Value for <input type="time"> in local time. */
export function toTimeInput(ts) {
  const d = new Date(ts);
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Combine date + time input values into a local timestamp, or NaN. */
export function fromInputs(dateValue, timeValue) {
  if (!dateValue || !timeValue) return NaN;
  const [y, mo, d] = dateValue.split('-').map(Number);
  const [h, mi] = timeValue.split(':').map(Number);
  return new Date(y, mo - 1, d, h, mi, 0, 0).getTime();
}
