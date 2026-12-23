import { hostnameOf } from './tabs.js';

/** Tiny element builder: h('div', { class: 'x', onclick }, child, 'text'). */
export function h(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value == null || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'dataset') Object.assign(node.dataset, value);
    else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2), value);
    else if (key in node && typeof value !== 'string') node[key] = value;
    else node.setAttribute(key, value === true ? '' : value);
  }
  for (const child of children.flat()) {
    if (child == null || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

/** SVG from a trusted, static markup string bundled with the extension. */
export function svg(markup) {
  const tpl = document.createElement('template');
  tpl.innerHTML = markup.trim();
  return tpl.content.firstElementChild;
}

export const ICONS = {
  close:
    '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 4.5l7 7m0-7l-7 7" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" fill="none"/></svg>',
  check:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>',
  calendar:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="3.5" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M3.5 9.5h17M8 3v4M16 3v4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  clock:
    '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.25" stroke="currentColor" stroke-width="1.5" fill="none"/><path d="M8 4.75V8l2.25 1.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>',
  trash:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 6.5h15M9.5 6.5V4.75c0-.7.55-1.25 1.25-1.25h2.5c.7 0 1.25.55 1.25 1.25V6.5M6.5 6.5l.85 12.1c.08 1.1 1 1.9 2.1 1.9h5.1c1.1 0 2.02-.8 2.1-1.9l.85-12.1M10 10.5v6M14 10.5v6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>',
  gear:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10.3 3.6a1.75 1.75 0 0 1 3.4 0l.2.8a1.75 1.75 0 0 0 2.5 1.05l.72-.4a1.75 1.75 0 0 1 2.4 2.4l-.4.72a1.75 1.75 0 0 0 1.05 2.5l.8.2a1.75 1.75 0 0 1 0 3.4l-.8.2a1.75 1.75 0 0 0-1.05 2.5l.4.72a1.75 1.75 0 0 1-2.4 2.4l-.72-.4a1.75 1.75 0 0 0-2.5 1.05l-.2.8a1.75 1.75 0 0 1-3.4 0l-.2-.8a1.75 1.75 0 0 0-2.5-1.05l-.72.4a1.75 1.75 0 0 1-2.4-2.4l.4-.72a1.75 1.75 0 0 0-1.05-2.5l-.8-.2a1.75 1.75 0 0 1 0-3.4l.8-.2A1.75 1.75 0 0 0 5.08 7.45l-.4-.72a1.75 1.75 0 0 1 2.4-2.4l.72.4a1.75 1.75 0 0 0 2.5-1.05z" stroke="currentColor" stroke-width="1.7" fill="none" stroke-linejoin="round"/><circle cx="12" cy="12" r="3" stroke="currentColor" stroke-width="1.7" fill="none"/></svg>',
  sun:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  keyboard:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2.5" y="6" width="19" height="12" rx="2.5" stroke="currentColor" stroke-width="1.7" fill="none"/><path d="M6 9.75h.01M9.33 9.75h.01M12.67 9.75h.01M16 9.75h.01M6 12.75h.01M18 12.75h.01M8.5 15h7" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><path d="M9.33 12.75h5.34" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-dasharray="0.01 2.67"/></svg>',
  bell:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5a5.5 5.5 0 0 0-5.5 5.5v3.6L5 15.5v1h14v-1l-1.5-2.9V9A5.5 5.5 0 0 0 12 3.5z" fill="currentColor"/><path d="M9.8 18.5a2.3 2.3 0 0 0 4.4 0z" fill="currentColor"/></svg>',
};

const TILE_COLORS = ['#FF9500', '#FF2D55', '#AF52DE', '#5856D6', '#007AFF', '#32ADE6', '#30B0C7', '#34C759', '#A2845E'];

/** The reminder's saved favicon, or a coloured letter tile when there is none. */
export function faviconFor(reminder, className = 'favicon') {
  if (reminder.icon) {
    return h('img', { class: className, src: reminder.icon, alt: '', draggable: 'false' });
  }
  const host = hostnameOf(reminder.url) || reminder.title || '?';
  const letter = (host.match(/[\p{L}\p{N}]/u)?.[0] ?? '?').toUpperCase();
  let hash = 0;
  for (const ch of host) hash = (hash * 31 + ch.codePointAt(0)) >>> 0;
  const tile = h('span', { class: `${className} monogram`, 'aria-hidden': 'true' }, letter);
  tile.style.setProperty('--tile', TILE_COLORS[hash % TILE_COLORS.length]);
  return tile;
}

/** Favicon for a live page, served from Chrome's favicon cache. */
export function pageFaviconUrl(pageUrl, size = 32) {
  const u = new URL(chrome.runtime.getURL('/_favicon/'));
  u.searchParams.set('pageUrl', pageUrl);
  u.searchParams.set('size', String(size));
  return u.toString();
}

/** Send a command to the service worker; rejects with a readable message. */
export async function send(type, payload = {}) {
  const res = await chrome.runtime.sendMessage({ type, ...payload });
  if (!res?.ok) throw new Error(res?.error || 'Something went wrong.');
  return res.result;
}

export const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
