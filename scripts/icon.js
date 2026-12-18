/**
 * The Circle Back app icon as SVG: a blue continuous-corner tile with a
 * white "come back around" arrow and clock hands.
 */

/** Superellipse path (Apple-style continuous corners). */
function squirclePath(x, y, size, n = 5, steps = 96) {
  const r = size / 2;
  const cx = x + r;
  const cy = y + r;
  const pts = [];
  for (let i = 0; i < steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    const c = Math.cos(t);
    const s = Math.sin(t);
    const px = cx + r * Math.sign(c) * Math.abs(c) ** (2 / n);
    const py = cy + r * Math.sign(s) * Math.abs(s) ** (2 / n);
    pts.push(`${px.toFixed(3)},${py.toFixed(3)}`);
  }
  return `M${pts.join('L')}Z`;
}

/**
 * @param {object} o
 * @param {number} o.canvas  Output size in px.
 * @param {number} o.pad     Transparent padding around the tile.
 * @param {number} o.weight  Stroke weight multiplier (thicker for tiny sizes).
 */
export function iconSvg({ canvas = 128, pad = 16, weight = 1 } = {}) {
  const tile = canvas - pad * 2;
  const k = tile / 100; // glyph is drawn in a 100-unit box
  const cx = 50;
  const cy = 50;
  const r = 25;
  const sw = 7.5 * weight;

  // Arc runs clockwise from 12 o'clock round to ~10 o'clock (300°).
  const endDeg = 292;
  const rad = (d) => (d * Math.PI) / 180;
  const pt = (deg, radius = r) => [cx + radius * Math.sin(rad(deg)), cy - radius * Math.cos(rad(deg))];
  const [sx, sy] = pt(0);
  const [ex, ey] = pt(endDeg);

  // Arrowhead at the end of the arc, pointing along the direction of travel.
  const tipDeg = 318;
  const [tx, ty] = pt(tipDeg);
  const head = 9.5 * Math.max(1, weight * 0.9);
  const [ox, oy] = pt(endDeg - 4, r + head);
  const [ix, iy] = pt(endDeg - 4, r - head);

  const f = (n) => (n * k + pad).toFixed(2);
  const s = (n) => (n * k).toFixed(2);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${canvas}" height="${canvas}" viewBox="0 0 ${canvas} ${canvas}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#4FA8FF"/>
      <stop offset="1" stop-color="#0064F0"/>
    </linearGradient>
    <linearGradient id="sheen" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#FFFFFF" stop-opacity="0.22"/>
      <stop offset="0.5" stop-color="#FFFFFF" stop-opacity="0"/>
    </linearGradient>
  </defs>
  <path d="${squirclePath(pad, pad, tile)}" fill="url(#bg)"/>
  <path d="${squirclePath(pad, pad, tile)}" fill="url(#sheen)"/>
  <g fill="none" stroke="#FFFFFF" stroke-linecap="round" stroke-linejoin="round" stroke-width="${s(sw)}">
    <path d="M${f(sx)} ${f(sy)} A${s(r)} ${s(r)} 0 1 1 ${f(ex)} ${f(ey)}"/>
    <path d="M${f(cx)} ${f(cy)} L${f(cx)} ${f(cy - 13)} M${f(cx)} ${f(cy)} L${f(cx + 9)} ${f(cy + 6)}" stroke-width="${s(sw * 0.86)}"/>
  </g>
  <path d="M${f(tx)} ${f(ty)} L${f(ox)} ${f(oy)} L${f(ix)} ${f(iy)} Z" fill="#FFFFFF" stroke="#FFFFFF" stroke-width="${s(2 * weight)}" stroke-linejoin="round"/>
</svg>`;
}
