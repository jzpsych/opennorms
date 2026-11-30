// pid5-kern.js
// Auswertung des PID-5 und seiner Kurzformen: Skalenwerte, Bezugsgruppe,
// Normwerte. Reine Funktionen ohne Seitenbezug; laufen im Browser und in Node.
//
// Fachlich eine Übertragung von pid5_platform.R (Version 2026-09-14) der
// formr-Plattform. Die R-Fassung bleibt die Referenz: tests/vergleich_mit_r.mjs
// prüft beide gegeneinander. Kommentare nennen die entsprechende R-Funktion.
//
// Datenquellen (siehe pid5-laden.js):
//   skalen.json            Auswertungsschlüssel (Itemzuordnung, Umpolungen, ...)
//   norms_<version>.csv    Normtabellen Gesamtbevölkerung / Geschlecht x Altersgruppe
//   alter_<version>.json   altersgenaue Normen (kompakt, verlustfrei umgewandelt)

import { t } from "./sprache.js";

export const KERN_VERSION = t("{version} (entspricht {referenz})", { version: "1.0.0", referenz: "pid5_platform.R 2026-09-14" });

// ---------------------------------------------------------------------------
// Numerik, wie R sie verwendet
// ---------------------------------------------------------------------------

function zweiSumme(a, b) {
  const s = a + b;
  const bv = s - a;
  return [s, (a - (s - bv)) + (b - bv)];
}

function teile(a) {
  const c = 134217729 * a; // 2^27 + 1
  const hoch = c - (c - a);
  return [hoch, a - hoch];
}

function zweiProdukt(a, b) {
  const p = a * b;
  const [ah, al] = teile(a);
  const [bh, bl] = teile(b);
  return [p, ((ah * bh - p) + ah * bl + al * bh) + al * bl];
}

// Mittelwert wie R's mean(): R summiert in erweiterter Genauigkeit und korrigiert
// einmal nach. Das Ergebnis ist praktisch immer der korrekt gerundete Mittelwert
// der Eingabewerte; hier mit doppelt-doppelter Arithmetik nachgebildet.
export function mittelR(werte) {
  const n = werte.length;
  if (n === 0) return NaN;
  let s = 0;
  let fehler = 0;
  for (const x of werte) {
    const [summe, e] = zweiSumme(s, x);
    s = summe;
    fehler += e;
  }
  const [hoch, tief] = zweiSumme(s, fehler);
  const q = hoch / n;
  const [p, pe] = zweiProdukt(q, n);
  return q + (((hoch - p) - pe) + tief) / n;
}

// round(x, 1) wie in R >= 4.0: nächstgelegener Wert mit einer Nachkommastelle,
// bei exaktem Gleichstand die gerade Ziffer.
export function rundeR1(x) {
  if (!Number.isFinite(x)) return x;
  const unten = Math.floor(x * 10) / 10;
  const oben = Math.ceil(x * 10) / 10;
  const du = Math.abs(x - unten);
  const dob = Math.abs(oben - x);
  if (du < dob) return unten;
  if (dob < du) return oben;
  return Math.round(unten * 10) % 2 === 0 ? unten : oben;
}

// round(m) für ganze Zahlen wie in R (IEC 60559: halbe Werte zur geraden Zahl)
function rundeGerade(x) {
  const f = Math.floor(x);
  const d = x - f;
  if (d < 0.5) return f;
  if (d > 0.5) return f + 1;
  return f % 2 === 0 ? f : f + 1;
}

const istZahl = (x) => typeof x === "number" && Number.isFinite(x);
const NA = null;

// ---------------------------------------------------------------------------
// CSV (RFC 4180, mit Anführungszeichen, wie die Normtabellen sie verwenden)
// ---------------------------------------------------------------------------

export function leseCSV(text) {
  const zeilen = [];
  let feld = "";
  let zeile = [];
  let inAnf = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inAnf) {
      if (c === '"') {
        if (text[i + 1] === '"') { feld += '"'; i++; } else inAnf = false;
      } else feld += c;
    } else if (c === '"') inAnf = true;
    else if (c === ",") { zeile.push(feld); feld = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      zeile.push(feld); feld = "";
      if (zeile.length > 1 || zeile[0] !== "") zeilen.push(zeile);
      zeile = [];
    } else feld += c;
  }
  if (feld !== "" || zeile.length) { zeile.push(feld); zeilen.push(zeile); }
  const kopf = zeilen.shift();
  return zeilen.map((z) => Object.fromEntries(kopf.map((k, j) => [k, z[j]])));
}

// ---------------------------------------------------------------------------
// Normtabellen aufbereiten
// ---------------------------------------------------------------------------

// norms_<version>.csv -> Nachschlagestruktur. Die Reihenfolge der Zeilen bleibt
// erhalten, weil R bei gleichem Abstand die erste Zeile nimmt (which.min).
export function zellnormenAus(csvText) {
  const index = new Map();
  for (const z of leseCSV(csvText)) {
    const schl = [z.level, z.scale, z.gender, z.age_group].join("|");
    if (!index.has(schl)) index.set(schl, { raw: [], T: [], lo: [], hi: [], p: [], x: [] });
    const e = index.get(schl);
    e.raw.push(parseFloat(z.raw));
    e.T.push(parseFloat(z.T));
    e.lo.push(z.T_int_lo === undefined || z.T_int_lo === "" || z.T_int_lo === "NA" ? NA : parseFloat(z.T_int_lo));
    e.hi.push(z.T_int_hi === undefined || z.T_int_hi === "" || z.T_int_hi === "NA" ? NA : parseFloat(z.T_int_hi));
    e.p.push(parseFloat(z.pctl_med));
    e.x.push(z.extrapolation === "1" || z.extrapolation === "TRUE");
  }
  return { art: "zellen", index };
}

// alter_<version>.json -> Nachschlagestruktur
export function altersnormenAus(json) {
  if (json.format !== "pid5-altersnormen-1") throw new Error(t("Unbekanntes Format der altersgenauen Normen"));
  return { art: "alter", alter: json.alter, skalen: json.skalen };
}

// R: which.min(abs(raw_col - value)) – erste Position des kleinsten Abstands
export function naechsteZeile(raster, wert) {
  if (!istZahl(wert) || raster.length === 0) return -1;
  let best = 0;
  let bestAbst = Math.abs(raster[0] - wert);
  for (let i = 1; i < raster.length; i++) {
    const a = Math.abs(raster[i] - wert);
    if (a < bestAbst) { best = i; bestAbst = a; }
  }
  return best;
}

// ---------------------------------------------------------------------------
// Skalenwerte (R: pf_score_items, pf_score_from_vector, pf_score_sums)
// ---------------------------------------------------------------------------

function zeileAus(scale, level, werte) {
  const beantwortet = werte.filter(istZahl);
  const summe = beantwortet.length ? beantwortet.reduce((a, b) => a + b, 0) : NA;
  return {
    scale, level, n_items: werte.length, n_answered: beantwortet.length,
    sum: summe, raw: beantwortet.length ? summe / beantwortet.length : NA,
  };
}

// Itemantworten. `antworten`: Objekt Bogenposition -> Antwort wie auf dem Bogen
// (kodierung 0: 0..3, kodierung 1: 1..4), fehlend = null/undefined/"".
export function bewerteItems(def, version, antworten, kodierung = 0) {
  const inst = def.instrumente[version];
  const x = {}; // interne Itemnummer -> 0..3 (umgepolt), sonst null
  const ids = inst.nummerierung === "full"
    ? [...new Set(Object.values(inst.facetten).flat())].sort((a, b) => a - b)
    : Array.from({ length: inst.items }, (_, i) => i + 1);
  for (const id of ids) x[id] = NA;
  inst.bogen_reihenfolge.forEach((intern, pos0) => {
    const roh = antworten[pos0 + 1];
    if (roh === undefined || roh === null || roh === "") return;
    let v = Number(roh);
    if (!Number.isFinite(v)) return;
    v = v - (kodierung === 1 ? 1 : 0);
    if (v < 0 || v > 3) return; // wie R: außerhalb des Bereichs -> fehlend
    x[intern] = v;
  });
  for (const r of inst.umgepolt) if (istZahl(x[r])) x[r] = 3 - x[r];
  return bewerteVektor(def, version, x);
}

export function bewerteVektor(def, version, x) {
  const inst = def.instrumente[version];
  const hole = (liste) => liste.map((id) => (istZahl(x[id]) ? x[id] : NA));
  let facetten = null;
  if (inst.facetten) {
    facetten = Object.entries(inst.facetten).map(([f, liste]) => zeileAus(f, "facet", hole(liste)));
  }
  const itemmittel = new Set(inst.itemmittel_domaenen || []);
  const domaenen = Object.entries(inst.domaenen).map(([d, komp]) => {
    if (inst.domaenen_typ === "item_mean" || itemmittel.has(d)) {
      const liste = typeof komp[0] === "number" ? komp : komp.flatMap((f) => inst.facetten[f]);
      return zeileAus(d, "domain", hole(liste));
    }
    const ft = facetten.filter((z) => komp.includes(z.scale));
    const summen = ft.map((z) => z.sum).filter(istZahl);
    const mittel = ft.map((z) => z.raw).filter(istZahl);
    return {
      scale: d, level: "domain",
      n_items: ft.reduce((a, z) => a + z.n_items, 0),
      n_answered: ft.reduce((a, z) => a + z.n_answered, 0),
      sum: summen.length ? summen.reduce((a, b) => a + b, 0) : NA,
      raw: mittel.length ? mittelR(mittel) : NA,
    };
  });
  const gesamt = zeileAus("total", "total", hole(inst.gesamt_items));
  return { facetten, domaenen, gesamt, x, items_verfuegbar: true };
}

// Summenwerte. `summen`/`fehlend`: Objekt Skala -> Zahl. Bei PID-5 und PID-5-SF
// Facetten, bei PID-5-BF und PID5BF+M Domänen.
export function bewerteSummen(def, version, summen, fehlend = {}, kodierung = 0) {
  const inst = def.instrumente[version];
  const ebene = inst.facetten_berichten ? "facet" : "domain";
  const schluessel = ebene === "facet" ? inst.facetten : inst.domaenen;
  const anzahl = (k) => {
    const ids = schluessel[k];
    return typeof ids[0] === "number" ? ids.length : ids.reduce((a, f) => a + inst.facetten[f].length, 0);
  };
  const tab = Object.keys(schluessel).map((k) => {
    const n = anzahl(k);
    let s = summen[k];
    s = s === undefined || s === null || s === "" || !Number.isFinite(Number(s)) ? NA : Number(s);
    let m = fehlend[k];
    m = m === undefined || m === null || m === "" || !Number.isFinite(Number(m)) ? 0 : Number(m);
    m = Math.max(0, Math.min(n, rundeGerade(m)));
    const beantwortet = n - m;
    if (s !== NA && kodierung === 1) s = s - beantwortet;
    let raw = NA;
    if (s === NA || beantwortet === 0) { s = NA; raw = NA; } else {
      s = Math.max(0, Math.min(3 * beantwortet, s));
      raw = s / beantwortet;
    }
    return { scale: k, level: ebene, n_items: n, n_answered: beantwortet, sum: s, raw };
  });
  const gesamtAus = (zeilen) => {
    const ans = zeilen.reduce((a, z) => a + z.n_answered, 0);
    const sw = zeilen.map((z) => z.sum).filter(istZahl);
    const sm = sw.length ? sw.reduce((a, b) => a + b, 0) : NA;
    return {
      scale: "total", level: "total", n_items: zeilen.reduce((a, z) => a + z.n_items, 0),
      n_answered: ans, sum: sm, raw: sm === NA || ans === 0 ? NA : sm / ans,
    };
  };
  if (ebene === "domain") {
    return {
      facetten: null, domaenen: tab,
      gesamt: gesamtAus(tab.filter((z) => inst.gesamt_domaenen.includes(z.scale))),
      items_verfuegbar: false,
    };
  }
  const domaenen = Object.entries(inst.domaenen).map(([d, komp]) => {
    const ft = tab.filter((z) => komp.includes(z.scale));
    const summenD = ft.map((z) => z.sum).filter(istZahl);
    const mittel = ft.map((z) => z.raw).filter(istZahl);
    return {
      scale: d, level: "domain",
      n_items: ft.reduce((a, z) => a + z.n_items, 0),
      n_answered: ft.reduce((a, z) => a + z.n_answered, 0),
      sum: summenD.length ? summenD.reduce((a, b) => a + b, 0) : NA,
      raw: mittel.length ? mittelR(mittel) : NA,
    };
  });
  return { facetten: tab, domaenen, gesamt: gesamtAus(tab), items_verfuegbar: false };
}

// ---------------------------------------------------------------------------
// Bezugsgruppe (R: pf_resolve_frame)
// ---------------------------------------------------------------------------

export function altersgruppe(def, alter) {
  const g = def.altersgruppen.grenzen; // [18, 35, 50, 65]
  if (!istZahl(alter) || alter < g[0]) return NA;
  for (let i = g.length - 1; i >= 0; i--) if (alter >= g[i]) return def.altersgruppen.labels[i];
  return NA;
}

// Rückgabe: frame, gender, age, age_group, hinweise (Kennungen für Texte)
export function loeseRahmen(def, wahl, geschlecht, alter, altersnormenVerfuegbar) {
  let frame = wahl || "overall";
  const g = geschlecht || "";
  const a = istZahl(alter) ? alter : NA;
  const hinweise = [];
  if (frame !== "overall") {
    if (g !== "m" && g !== "f") { hinweise.push("frame_fallback_gender"); frame = "overall"; }
    else if (a === NA || a < 18) { hinweise.push("frame_fallback_age"); frame = "overall"; }
  }
  if (frame === "age" && !altersnormenVerfuegbar) { hinweise.push("frame_fallback_age_table"); frame = "cell"; }
  const ag = frame !== "overall" ? altersgruppe(def, a) : NA;
  return {
    frame, gender: frame === "overall" ? "all" : g, age: a,
    age_group: frame === "overall" ? "all" : ag, hinweise,
  };
}

// ---------------------------------------------------------------------------
// Normwerte nachschlagen (R: pf_lookup, pf_add_norms)
// ---------------------------------------------------------------------------

export function schlageNach(normen, level, scale, raw, fr, band = null) {
  const leer = { T: NA, T_lo: NA, T_hi: NA, pctl: NA, extrap: NA, approx: false };
  if (!istZahl(raw)) return leer;
  if (fr.frame === "age") {
    const s = normen.skalen[level + "|" + scale];
    if (!s) return leer;
    const amin = normen.alter[0];
    const amax = normen.alter[normen.alter.length - 1];
    const a = Math.min(Math.max(fr.age, amin), amax);
    const ai = normen.alter.indexOf(a); // nicht ganzzahliges Alter: keine Zeile, wie in R
    if (ai < 0 || !s.T10[fr.gender]) return leer;
    const i = naechsteZeile(s.raw, raw);
    const ok = s.ok[fr.gender][ai];
    const res = {
      T: s.T10[fr.gender][ai][i] / 10, T_lo: NA, T_hi: NA,
      pctl: s.P10000[fr.gender][ai][i] / 10000,
      extrap: !(ok && i >= ok[0] && i <= ok[1]), approx: false,
    };
    // Die altersgenauen Tabellen enthalten kein Intervall: Intervall der Zelle
    // Geschlecht x Altersgruppe übertragen und um den altersgenauen T-Wert zentrieren.
    if (band) {
      const b = band.index.get([level, scale, fr.gender, fr.age_group].join("|"));
      if (b && b.raw.length) {
        const j = naechsteZeile(b.raw, raw);
        res.T_lo = rundeR1(res.T - (b.T[j] - b.lo[j]));
        res.T_hi = rundeR1(res.T + (b.hi[j] - b.T[j]));
        res.approx = true;
      }
    }
    return res;
  }
  const d = normen.index.get([level, scale, fr.gender, fr.age_group].join("|"));
  if (!d || d.raw.length === 0) return leer;
  const i = naechsteZeile(d.raw, raw);
  return {
    T: d.T[i], T_lo: d.lo[i], T_hi: d.hi[i], pctl: d.p[i],
    extrap: d.x[i], approx: false,
  };
}

export function normiere(def, zeilen, normen, fr, band = null) {
  if (!zeilen) return null;
  return zeilen.map((z) => {
    const n = schlageNach(normen, z.level, z.scale, z.raw, fr, band);
    return {
      ...z, ...n,
      flag_missing: istZahl(z.raw) && z.n_answered < def.fehlend_toleranz * z.n_items,
      flag_none: !istZahl(z.raw),
      flag_extrap: n.extrap === true,
    };
  });
}

// ---------------------------------------------------------------------------
// Gesamtablauf (R: pf_run)
// ---------------------------------------------------------------------------
// eingabe = { version, modus: "items" | "summen", kodierung: 0 | 1,
//             antworten (Modus items) | summen + fehlend (Modus summen),
//             rahmen: "overall" | "cell" | "age", geschlecht, alter }
// normen  = { zellen: zellnormenAus(...), alter: altersnormenAus(...) | null }
export function auswerten(def, eingabe, normen) {
  const { version, modus } = eingabe;
  if (!def.instrumente[version]) throw new Error(t("Unbekannte Version: {version}", { version }));
  const inst = def.instrumente[version];
  const fr = loeseRahmen(def, eingabe.rahmen, eingabe.geschlecht, eingabe.alter,
    eingabe.rahmen === "age" && !!normen.alter);
  const benutze = fr.frame === "age" ? normen.alter : normen.zellen;
  const band = fr.frame === "age" ? normen.zellen : null;
  const sc = modus === "items"
    ? bewerteItems(def, version, eingabe.antworten || {}, eingabe.kodierung || 0)
    : bewerteSummen(def, version, eingabe.summen || {}, eingabe.fehlend || {}, eingabe.kodierung || 0);
  return {
    ok: true, version, modus, rahmen: fr,
    domaenen: normiere(def, sc.domaenen, benutze, fr, band),
    gesamt: normiere(def, [sc.gesamt], benutze, fr, band)[0],
    facetten: inst.facetten_berichten ? normiere(def, sc.facetten, benutze, fr, band) : null,
    x: sc.x || null,
  };
}
