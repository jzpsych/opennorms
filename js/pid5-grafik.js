// pid5-grafik.js – Profilgrafiken als SVG (ohne Bibliotheken), angelehnt an
// pf_plot_domains() und pf_plot_facets() der formr-Plattform.
// Farben der Bereiche wie dort; Text, Punkte und Achsen folgen der Textfarbe,
// damit die Grafik im hellen und dunklen Design sowie im Druck lesbar ist.

import { t } from "./sprache.js";

const BAND_FARBEN = ["#fdf0d5", "#f8c9a0", "#f28e7a"]; // leicht, mäßig, stark erhöht
const SCHWELLEN = [60, 65, 70];

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const zahl = (x) => typeof x === "number" && Number.isFinite(x);
const r1 = (x) => Math.round(x * 10) / 10;

// R: pf_y_limits
export function achsenGrenzen(werteLo, werteHi) {
  const lo = Math.min(20, ...werteLo.filter(zahl).map((v) => v - 3));
  const hi = Math.max(80, ...werteHi.filter(zahl).map((v) => v + 3));
  return [Math.max(0, Math.floor(lo / 5) * 5), Math.min(100, Math.ceil(hi / 5) * 5)];
}

// strwrap(width = 12): an Leerzeichen umbrechen
function umbrechen(text, breite = 12) {
  const woerter = String(text).split(/\s+/);
  const zeilen = [];
  let akt = "";
  for (const w of woerter) {
    if (akt && (akt + " " + w).length > breite) { zeilen.push(akt); akt = w; } else akt = akt ? akt + " " + w : w;
  }
  if (akt) zeilen.push(akt);
  return zeilen;
}

function punkt(form, x, y, offen, groesse) {
  const stil = offen
    ? `fill="var(--pr-hintergrund, #fff)" stroke="currentColor" stroke-width="1.6"`
    : `fill="currentColor" stroke="currentColor" stroke-width="1"`;
  if (form === "kreis") return `<circle cx="${r1(x)}" cy="${r1(y)}" r="${groesse}" ${stil}/>`;
  if (form === "quadrat") {
    const s = groesse * 1.7;
    return `<rect x="${r1(x - s / 2)}" y="${r1(y - s / 2)}" width="${r1(s)}" height="${r1(s)}" ${stil}/>`;
  }
  const s = groesse * 1.6; // Raute
  return `<path d="M${r1(x)} ${r1(y - s)} L${r1(x + s)} ${r1(y)} L${r1(x)} ${r1(y + s)} L${r1(x - s)} ${r1(y)} Z" ${stil}/>`;
}

// Domänenprofil: Domänen und rechts, abgesetzt, der Gesamtwert
export function profilDomaenen(zeilen, beschriftungen, bandTexte, titel, untertitel) {
  const W = 760, H = 410, L = 54, R = 118, O = 14, U = 78;
  const pw = W - L - R, ph = H - O - U;
  const [ymin, ymax] = achsenGrenzen(zeilen.flatMap((z) => [z.T_lo, z.T]), zeilen.flatMap((z) => [z.T_hi, z.T]));
  const y = (w) => O + (ymax - Math.min(Math.max(w, ymin), ymax)) / (ymax - ymin) * ph;
  const n = zeilen.length;
  const schritt = pw / (n + 0.6);
  const x = (i) => L + (i + 0.8) * schritt;
  const teile = [];

  teile.push(`<g opacity="0.55">`);
  const grenzen = [...SCHWELLEN, Infinity];
  for (let b = 0; b < 3; b++) {
    const von = Math.max(grenzen[b], ymin), bis = Math.min(grenzen[b + 1], ymax);
    if (bis > von) teile.push(`<rect x="${L}" y="${r1(y(bis))}" width="${pw}" height="${r1(y(von) - y(bis))}" fill="${BAND_FARBEN[b]}"/>`);
  }
  teile.push(`</g>`);
  for (let w = Math.ceil(ymin / 10) * 10; w <= ymax; w += 10) {
    teile.push(`<line x1="${L}" x2="${L + pw}" y1="${r1(y(w))}" y2="${r1(y(w))}" stroke="currentColor" stroke-opacity="0.12"/>`);
    teile.push(`<text x="${L - 8}" y="${r1(y(w) + 4)}" text-anchor="end" font-size="12" fill="currentColor">${w}</text>`);
  }
  for (const s of SCHWELLEN) {
    if (s > ymin && s < ymax) teile.push(`<line x1="${L}" x2="${L + pw}" y1="${r1(y(s))}" y2="${r1(y(s))}" stroke="currentColor" stroke-opacity="0.45" stroke-width="0.8"/>`);
  }
  teile.push(`<line x1="${L}" x2="${L + pw}" y1="${r1(y(50))}" y2="${r1(y(50))}" stroke="currentColor" stroke-opacity="0.75" stroke-width="1.2" stroke-dasharray="6 4"/>`);
  bandTexte.forEach((w, b) => {
    const s = SCHWELLEN[b];
    if (s < ymax) teile.push(`<text x="${L + pw + 8}" y="${r1(y(s + 0.6))}" font-size="11.5" fill="currentColor" opacity="0.8">${esc(w)}</text>`);
  });
  const trenn = L + (n - 1 + 0.3) * schritt;
  teile.push(`<line x1="${r1(trenn)}" x2="${r1(trenn)}" y1="${O}" y2="${O + ph}" stroke="currentColor" stroke-opacity="0.5" stroke-dasharray="2 4"/>`);
  teile.push(`<line x1="${L}" x2="${L}" y1="${O}" y2="${O + ph}" stroke="currentColor" stroke-width="1.2"/>`);
  teile.push(`<line x1="${L}" x2="${L + pw}" y1="${O + ph}" y2="${O + ph}" stroke="currentColor" stroke-width="1.2"/>`);
  teile.push(`<text transform="translate(16 ${r1(O + ph / 2)}) rotate(-90)" text-anchor="middle" font-size="13" font-weight="600" fill="currentColor">${esc(t("T-Wert"))}</text>`);

  zeilen.forEach((z, i) => {
    const xi = x(i);
    const gesamt = z.scale === "total";
    if (zahl(z.T_lo) && zahl(z.T_hi)) {
      teile.push(`<line x1="${r1(xi)}" x2="${r1(xi)}" y1="${r1(y(z.T_lo))}" y2="${r1(y(z.T_hi))}" style="stroke: var(--pr-intervall, #1f4e79)" stroke-width="9" stroke-opacity="0.85"/>`);
    }
    if (zahl(z.T)) teile.push(punkt(gesamt ? "raute" : "kreis", xi, y(z.T), z.flag_missing, gesamt ? 6 : 5.5));
    const zeilenText = umbrechen(beschriftungen[i]);
    const versatz = (i % 2) * 30; // wie guide_axis(n.dodge = 2)
    zeilenText.forEach((w, k) => {
      teile.push(`<text x="${r1(xi)}" y="${O + ph + 18 + versatz + k * 14}" text-anchor="middle" font-size="12.5" fill="currentColor"${gesamt ? ' font-weight="600"' : ""}>${esc(w)}</text>`);
    });
  });

  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="pr-gd-t pr-gd-d" class="pr-grafik" xmlns="http://www.w3.org/2000/svg">` +
    `<title id="pr-gd-t">${esc(titel)}</title><desc id="pr-gd-d">${esc(untertitel)}</desc>${teile.join("")}</svg>`;
}

// Facettenprofil: waagerecht, nach Domänen gruppiert
export function profilFacetten(gruppen, titel, untertitel) {
  // gruppen: [{ titel, zeilen: [{ label, primaer, T, T_lo, T_hi, flag_missing }] }]
  const alle = gruppen.flatMap((g) => g.zeilen);
  // Platz für die längste Beschriftung (ca. 7 px je Zeichen bei 12,5 px Schriftgröße)
  const laengste = Math.max(...alle.map((z) => String(z.label).length));
  const W = 760, L = Math.round(Math.min(340, Math.max(200, 18 + 7 * laengste))), R = 22, O = 8, U = 52, ZH = 21, GH = 26;
  const pw = W - L - R;
  const ph = gruppen.length * GH + alle.length * ZH;
  const H = O + ph + U;
  const [xmin, xmax] = achsenGrenzen(alle.flatMap((z) => [z.T_lo, z.T]), alle.flatMap((z) => [z.T_hi, z.T]));
  const x = (w) => L + (Math.min(Math.max(w, xmin), xmax) - xmin) / (xmax - xmin) * pw;
  const teile = [];

  teile.push(`<g opacity="0.55">`);
  const grenzen = [...SCHWELLEN, Infinity];
  for (let b = 0; b < 3; b++) {
    const von = Math.max(grenzen[b], xmin), bis = Math.min(grenzen[b + 1], xmax);
    if (bis > von) teile.push(`<rect x="${r1(x(von))}" y="${O}" width="${r1(x(bis) - x(von))}" height="${ph}" fill="${BAND_FARBEN[b]}"/>`);
  }
  teile.push(`</g>`);
  for (let w = Math.ceil(xmin / 10) * 10; w <= xmax; w += 10) {
    teile.push(`<line y1="${O}" y2="${O + ph}" x1="${r1(x(w))}" x2="${r1(x(w))}" stroke="currentColor" stroke-opacity="0.12"/>`);
    teile.push(`<text x="${r1(x(w))}" y="${O + ph + 18}" text-anchor="middle" font-size="12" fill="currentColor">${w}</text>`);
  }
  for (const s of SCHWELLEN) {
    if (s > xmin && s < xmax) teile.push(`<line y1="${O}" y2="${O + ph}" x1="${r1(x(s))}" x2="${r1(x(s))}" stroke="currentColor" stroke-opacity="0.45" stroke-width="0.8"/>`);
  }
  teile.push(`<line y1="${O}" y2="${O + ph}" x1="${r1(x(50))}" x2="${r1(x(50))}" stroke="currentColor" stroke-opacity="0.75" stroke-width="1.2" stroke-dasharray="6 4"/>`);
  teile.push(`<line x1="${L}" x2="${L + pw}" y1="${O + ph}" y2="${O + ph}" stroke="currentColor" stroke-width="1.2"/>`);
  teile.push(`<text x="${r1(L + pw / 2)}" y="${O + ph + 40}" text-anchor="middle" font-size="13" font-weight="600" fill="currentColor">${esc(t("T-Wert"))}</text>`);

  let yy = O;
  for (const g of gruppen) {
    teile.push(`<rect x="0" y="${yy + 2}" width="${W}" height="${GH - 4}" fill="currentColor" fill-opacity="0.07"/>`);
    teile.push(`<text x="8" y="${yy + GH / 2 + 4.5}" font-size="12.5" font-weight="700" fill="currentColor">${esc(g.titel)}</text>`);
    yy += GH;
    for (const z of g.zeilen) {
      const ym = yy + ZH / 2;
      teile.push(`<text x="${L - 10}" y="${r1(ym + 4)}" text-anchor="end" font-size="12.5" fill="currentColor"${z.primaer ? ' font-weight="600"' : ""}>${esc(z.label)}</text>`);
      if (zahl(z.T_lo) && zahl(z.T_hi)) {
        teile.push(`<line y1="${r1(ym)}" y2="${r1(ym)}" x1="${r1(x(z.T_lo))}" x2="${r1(x(z.T_hi))}" style="stroke: var(--pr-intervall, #1f4e79)" stroke-width="7" stroke-opacity="0.85"/>`);
      }
      if (zahl(z.T)) teile.push(punkt(z.primaer ? "kreis" : "quadrat", x(z.T), ym, z.flag_missing, 4.6));
      yy += ZH;
    }
  }
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="pr-gf-t pr-gf-d" class="pr-grafik" xmlns="http://www.w3.org/2000/svg">` +
    `<title id="pr-gf-t">${esc(titel)}</title><desc id="pr-gf-d">${esc(untertitel)}</desc>${teile.join("")}</svg>`;
}
