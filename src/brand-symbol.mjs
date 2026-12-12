/**
 * ESSMOR mark: golden-ratio construction. A golden rectangle subdivided into squares (engineering grid)
 * and the golden spiral drawn through them in gold, ending in a focal point.
 * Grid inherits currentColor; spiral and point take --essmor-mark-accent. No IDs, masks or gradients.
 * Every cell carries --i for staggered CSS entrances; the spiral carries its length as --len to be drawn in.
 */

export const BRAND_SYMBOL_VIEWBOX = '0 0 120 120';
export const BRAND_ACCENT = '#d8b878';

const PHI = (1 + Math.sqrt(5)) / 2;
const f = v => +v.toFixed(2);

function construction(W = 106, steps = 6, turns = 5) {
  let x = (120 - W) / 2, w = W, h = W / PHI, y = (120 - h) / 2;
  const cells = [], arcs = [];
  for (let i = 0; i < steps; i++) {
    const s = Math.min(w, h), dir = i % 4;
    let sx, sy, from, to;
    if (dir === 0) { sx = x; sy = y; x += s; w -= s; from = [sx, sy + s]; to = [sx + s, sy]; }
    else if (dir === 1) { sx = x + w - s; sy = y; y += s; h -= s; from = [sx, sy]; to = [sx + s, sy + s]; }
    else if (dir === 2) { sx = x + w - s; sy = y + h - s; w -= s; from = [sx + s, sy]; to = [sx, sy + s]; }
    else { sx = x; sy = y + h - s; h -= s; from = [sx + s, sy + s]; to = [sx, sy]; }
    cells.push([sx, sy, s]);
    arcs.push({ from, to, r: s });
  }
  const used = arcs.slice(0, turns);
  const spiral = `M${f(arcs[0].from[0])} ${f(arcs[0].from[1])}` + used.map(a => `A${f(a.r)} ${f(a.r)} 0 0 1 ${f(a.to[0])} ${f(a.to[1])}`).join('');
  const end = used[used.length - 1].to;
  const length = used.reduce((sum, a) => sum + Math.PI / 2 * a.r, 0);
  return { cells, spiral, end, length, frame: [(120 - W) / 2, (120 - W / PHI) / 2, W, W / PHI] };
}

const C = construction();

const paths = ({ grid, gridOpacity, spiral, dot, cells }) => `
<g class="brand-symbol-geometry" fill="none">
  <g class="brand-grid" stroke="currentColor" stroke-width="${grid}" opacity="${gridOpacity}">${C.cells.slice(0, cells).map(([x, y, s], i) => `<rect class="brand-cell" style="--i:${i}" x="${f(x)}" y="${f(y)}" width="${f(s)}" height="${f(s)}"/>`).join('')}</g>
  <path class="brand-spiral" style="--len:${Math.ceil(C.length)}" d="${C.spiral}" stroke="${BRAND_ACCENT}" stroke-width="${spiral}" stroke-linecap="round"/>
  <circle class="brand-focus" cx="${f(C.end[0])}" cy="${f(C.end[1])}" r="${dot}" fill="${BRAND_ACCENT}"/>
</g>`;

/** Display cut (40 px and up) and a compact cut with a heavier spiral and a simpler grid for headers, tabs and favicons. */
export const BRAND_SYMBOL_PATHS = paths({ grid: .9, gridOpacity: .42, spiral: 1.54, dot: 2.4, cells: 6 });
export const BRAND_SYMBOL_PATHS_COMPACT = paths({ grid: 2.2, gridOpacity: .5, spiral: 3.92, dot: 4.4, cells: 3 });

const escapeAttribute = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;'
}[char]));

/** A label makes the SVG an accessible image; the empty default is decorative. */
export function renderBrandSymbol({ className = 'mark', label = '', size = 48, compact = false } = {}) {
  const dimension = Number.isFinite(Number(size)) && Number(size) > 0 ? Number(size) : 48;
  const accessibility = label
    ? `role="img" aria-label="${escapeAttribute(label)}"`
    : 'aria-hidden="true"';
  return `<svg xmlns="http://www.w3.org/2000/svg" class="${escapeAttribute(className)}" width="${dimension}" height="${dimension}" viewBox="${BRAND_SYMBOL_VIEWBOX}" fill="none" ${accessibility} focusable="false">${compact ? BRAND_SYMBOL_PATHS_COMPACT : BRAND_SYMBOL_PATHS}</svg>`;
}
