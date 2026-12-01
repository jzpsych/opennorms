// pid5-chart.js – profile charts as SVG (without libraries), modeled on
// pf_plot_domains() and pf_plot_facets() of the formr platform.
// Colors of the bands as there; text, dots, and axes follow the text color,
// so that the chart is legible in the light and dark design and in print.

import { t } from "./i18n.js";

const BAND_COLORS = ["#fdf0d5", "#f8c9a0", "#f28e7a"]; // mildly, moderately, severely elevated
const THRESHOLDS = [60, 65, 70];

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const isNumber = (x) => typeof x === "number" && Number.isFinite(x);
const r1 = (x) => Math.round(x * 10) / 10;

// R: pf_y_limits
export function axisLimits(valuesLo, valuesHi) {
  const lo = Math.min(20, ...valuesLo.filter(isNumber).map((v) => v - 3));
  const hi = Math.max(80, ...valuesHi.filter(isNumber).map((v) => v + 3));
  return [Math.max(0, Math.floor(lo / 5) * 5), Math.min(100, Math.ceil(hi / 5) * 5)];
}

// strwrap(width = 12): wrap at spaces
function wrap(text, width = 12) {
  const words = String(text).split(/\s+/);
  const lines = [];
  let current = "";
  for (const w of words) {
    if (current && (current + " " + w).length > width) { lines.push(current); current = w; } else current = current ? current + " " + w : w;
  }
  if (current) lines.push(current);
  return lines;
}

function marker(shape, x, y, open, size) {
  const style = open
    ? `fill="var(--calc-background, #fff)" stroke="currentColor" stroke-width="1.6"`
    : `fill="currentColor" stroke="currentColor" stroke-width="1"`;
  if (shape === "circle") return `<circle cx="${r1(x)}" cy="${r1(y)}" r="${size}" ${style}/>`;
  if (shape === "square") {
    const s = size * 1.7;
    return `<rect x="${r1(x - s / 2)}" y="${r1(y - s / 2)}" width="${r1(s)}" height="${r1(s)}" ${style}/>`;
  }
  const s = size * 1.6; // diamond
  return `<path d="M${r1(x)} ${r1(y - s)} L${r1(x + s)} ${r1(y)} L${r1(x)} ${r1(y + s)} L${r1(x - s)} ${r1(y)} Z" ${style}/>`;
}

// Domain profile: the domains and, set off on the right, the total score
export function domainProfile(rows, captions, bandTexts, title, subtitle) {
  const W = 760, H = 410, L = 54, R = 118, O = 14, U = 78;
  const pw = W - L - R, ph = H - O - U;
  const [ymin, ymax] = axisLimits(rows.flatMap((r) => [r.T_lo, r.T]), rows.flatMap((r) => [r.T_hi, r.T]));
  const y = (w) => O + (ymax - Math.min(Math.max(w, ymin), ymax)) / (ymax - ymin) * ph;
  const n = rows.length;
  const step = pw / (n + 0.6);
  const x = (i) => L + (i + 0.8) * step;
  const parts = [];

  parts.push(`<g opacity="0.55">`);
  const limits = [...THRESHOLDS, Infinity];
  for (let b = 0; b < 3; b++) {
    const from = Math.max(limits[b], ymin), to = Math.min(limits[b + 1], ymax);
    if (to > from) parts.push(`<rect x="${L}" y="${r1(y(to))}" width="${pw}" height="${r1(y(from) - y(to))}" fill="${BAND_COLORS[b]}"/>`);
  }
  parts.push(`</g>`);
  for (let w = Math.ceil(ymin / 10) * 10; w <= ymax; w += 10) {
    parts.push(`<line x1="${L}" x2="${L + pw}" y1="${r1(y(w))}" y2="${r1(y(w))}" stroke="currentColor" stroke-opacity="0.12"/>`);
    parts.push(`<text x="${L - 8}" y="${r1(y(w) + 4)}" text-anchor="end" font-size="12" fill="currentColor">${w}</text>`);
  }
  for (const s of THRESHOLDS) {
    if (s > ymin && s < ymax) parts.push(`<line x1="${L}" x2="${L + pw}" y1="${r1(y(s))}" y2="${r1(y(s))}" stroke="currentColor" stroke-opacity="0.45" stroke-width="0.8"/>`);
  }
  parts.push(`<line x1="${L}" x2="${L + pw}" y1="${r1(y(50))}" y2="${r1(y(50))}" stroke="currentColor" stroke-opacity="0.75" stroke-width="1.2" stroke-dasharray="6 4"/>`);
  bandTexts.forEach((w, b) => {
    const s = THRESHOLDS[b];
    if (s < ymax) parts.push(`<text x="${L + pw + 8}" y="${r1(y(s + 0.6))}" font-size="11.5" fill="currentColor" opacity="0.8">${esc(w)}</text>`);
  });
  const divider = L + (n - 1 + 0.3) * step;
  parts.push(`<line x1="${r1(divider)}" x2="${r1(divider)}" y1="${O}" y2="${O + ph}" stroke="currentColor" stroke-opacity="0.5" stroke-dasharray="2 4"/>`);
  parts.push(`<line x1="${L}" x2="${L}" y1="${O}" y2="${O + ph}" stroke="currentColor" stroke-width="1.2"/>`);
  parts.push(`<line x1="${L}" x2="${L + pw}" y1="${O + ph}" y2="${O + ph}" stroke="currentColor" stroke-width="1.2"/>`);
  parts.push(`<text transform="translate(16 ${r1(O + ph / 2)}) rotate(-90)" text-anchor="middle" font-size="13" font-weight="600" fill="currentColor">${esc(t("T-Wert"))}</text>`);

  rows.forEach((r, i) => {
    const xi = x(i);
    const total = r.scale === "total";
    if (isNumber(r.T_lo) && isNumber(r.T_hi)) {
      parts.push(`<line x1="${r1(xi)}" x2="${r1(xi)}" y1="${r1(y(r.T_lo))}" y2="${r1(y(r.T_hi))}" style="stroke: var(--calc-interval, #1f4e79)" stroke-width="9" stroke-opacity="0.85"/>`);
    }
    if (isNumber(r.T)) parts.push(marker(total ? "diamond" : "circle", xi, y(r.T), r.flag_missing, total ? 6 : 5.5));
    const lines = wrap(captions[i]);
    const offset = (i % 2) * 30; // as guide_axis(n.dodge = 2)
    lines.forEach((w, k) => {
      parts.push(`<text x="${r1(xi)}" y="${O + ph + 18 + offset + k * 14}" text-anchor="middle" font-size="12.5" fill="currentColor"${total ? ' font-weight="600"' : ""}>${esc(w)}</text>`);
    });
  });

  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="calc-chart-domains-title calc-chart-domains-desc" class="calc-chart" xmlns="http://www.w3.org/2000/svg">` +
    `<title id="calc-chart-domains-title">${esc(title)}</title><desc id="calc-chart-domains-desc">${esc(subtitle)}</desc>${parts.join("")}</svg>`;
}

// Facet profile: horizontal, grouped by domain
export function facetProfile(groups, title, subtitle) {
  // groups: [{ title, rows: [{ label, primary, T, T_lo, T_hi, flag_missing }] }]
  const all = groups.flatMap((g) => g.rows);
  // Room for the longest caption (about 7 px per character at a font size of 12.5 px)
  const longest = Math.max(...all.map((r) => String(r.label).length));
  const W = 760, L = Math.round(Math.min(340, Math.max(200, 18 + 7 * longest))), R = 22, O = 8, U = 52, RH = 21, GH = 26;
  const pw = W - L - R;
  const ph = groups.length * GH + all.length * RH;
  const H = O + ph + U;
  const [xmin, xmax] = axisLimits(all.flatMap((r) => [r.T_lo, r.T]), all.flatMap((r) => [r.T_hi, r.T]));
  const x = (w) => L + (Math.min(Math.max(w, xmin), xmax) - xmin) / (xmax - xmin) * pw;
  const parts = [];

  parts.push(`<g opacity="0.55">`);
  const limits = [...THRESHOLDS, Infinity];
  for (let b = 0; b < 3; b++) {
    const from = Math.max(limits[b], xmin), to = Math.min(limits[b + 1], xmax);
    if (to > from) parts.push(`<rect x="${r1(x(from))}" y="${O}" width="${r1(x(to) - x(from))}" height="${ph}" fill="${BAND_COLORS[b]}"/>`);
  }
  parts.push(`</g>`);
  for (let w = Math.ceil(xmin / 10) * 10; w <= xmax; w += 10) {
    parts.push(`<line y1="${O}" y2="${O + ph}" x1="${r1(x(w))}" x2="${r1(x(w))}" stroke="currentColor" stroke-opacity="0.12"/>`);
    parts.push(`<text x="${r1(x(w))}" y="${O + ph + 18}" text-anchor="middle" font-size="12" fill="currentColor">${w}</text>`);
  }
  for (const s of THRESHOLDS) {
    if (s > xmin && s < xmax) parts.push(`<line y1="${O}" y2="${O + ph}" x1="${r1(x(s))}" x2="${r1(x(s))}" stroke="currentColor" stroke-opacity="0.45" stroke-width="0.8"/>`);
  }
  parts.push(`<line y1="${O}" y2="${O + ph}" x1="${r1(x(50))}" x2="${r1(x(50))}" stroke="currentColor" stroke-opacity="0.75" stroke-width="1.2" stroke-dasharray="6 4"/>`);
  parts.push(`<line x1="${L}" x2="${L + pw}" y1="${O + ph}" y2="${O + ph}" stroke="currentColor" stroke-width="1.2"/>`);
  parts.push(`<text x="${r1(L + pw / 2)}" y="${O + ph + 40}" text-anchor="middle" font-size="13" font-weight="600" fill="currentColor">${esc(t("T-Wert"))}</text>`);

  let yy = O;
  for (const g of groups) {
    parts.push(`<rect x="0" y="${yy + 2}" width="${W}" height="${GH - 4}" fill="currentColor" fill-opacity="0.07"/>`);
    parts.push(`<text x="8" y="${yy + GH / 2 + 4.5}" font-size="12.5" font-weight="700" fill="currentColor">${esc(g.title)}</text>`);
    yy += GH;
    for (const r of g.rows) {
      const ym = yy + RH / 2;
      parts.push(`<text x="${L - 10}" y="${r1(ym + 4)}" text-anchor="end" font-size="12.5" fill="currentColor"${r.primary ? ' font-weight="600"' : ""}>${esc(r.label)}</text>`);
      if (isNumber(r.T_lo) && isNumber(r.T_hi)) {
        parts.push(`<line y1="${r1(ym)}" y2="${r1(ym)}" x1="${r1(x(r.T_lo))}" x2="${r1(x(r.T_hi))}" style="stroke: var(--calc-interval, #1f4e79)" stroke-width="7" stroke-opacity="0.85"/>`);
      }
      if (isNumber(r.T)) parts.push(marker(r.primary ? "circle" : "square", x(r.T), ym, r.flag_missing, 4.6));
      yy += RH;
    }
  }
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="calc-chart-facets-title calc-chart-facets-desc" class="calc-chart" xmlns="http://www.w3.org/2000/svg">` +
    `<title id="calc-chart-facets-title">${esc(title)}</title><desc id="calc-chart-facets-desc">${esc(subtitle)}</desc>${parts.join("")}</svg>`;
}
