// vergleich_mit_r.mjs
// Vergleicht die JavaScript-Auswertung (js/pid5-kern.js) mit Referenzfällen,
// die tests/referenz_aus_r.R mit dem Original-Skript pid5_platform.R erzeugt.
//
//   Rscript tests/referenz_aus_r.R            # schreibt tests/referenzfaelle.json
//   node tests/vergleich_mit_r.mjs            # vergleicht, Exit-Code 1 bei Abweichung
//   node tests/vergleich_mit_r.mjs andere_datei.json
//
// Grenzfälle: Liegt ein Rohwert (nur bei fehlenden Items möglich) genau zwischen
// zwei Zeilen der Normtabelle, entscheiden Rundungsdetails, welche Zeile gewählt
// wird – in R sogar je nach Rechnerarchitektur. Solche Fälle werden gesondert
// ausgewiesen und zählen nicht als Fehler.

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { auswerten, zellnormenAus, altersnormenAus } from "../js/pid5-kern.js";

const wurzel = join(dirname(fileURLToPath(import.meta.url)), "..");
const daten = join(wurzel, "daten", "pid5");
const datei = process.argv[2] || join(wurzel, "tests", "referenzfaelle.json");
const def = JSON.parse(readFileSync(join(daten, "skalen.json"), "utf8"));
const ref = JSON.parse(readFileSync(datei, "utf8"));

const cache = new Map();
function normenFuer(version, mitAlter) {
  if (!cache.has(version)) {
    cache.set(version, {
      zellen: zellnormenAus(readFileSync(join(daten, "normen", `norms_${version}.csv`), "utf8")),
      alter: altersnormenAus(JSON.parse(readFileSync(join(daten, "normen", `alter_${version}.json`), "utf8"))),
    });
  }
  const n = cache.get(version);
  return { zellen: n.zellen, alter: mitAlter ? n.alter : null };
}

// R-Spaltennamen (pid5_<k>, Werte 1..4 wie in formr) -> Bogenpositionen
function antwortenAusR(version, items) {
  const reihenfolge = def.instrumente[version].bogen_reihenfolge;
  const pos = new Map(reihenfolge.map((intern, i) => [intern, i + 1]));
  const out = {};
  for (const [name, wert] of Object.entries(items || {})) {
    const k = Number(name.replace("pid5_", ""));
    if (wert !== null && wert !== undefined) out[pos.get(k)] = wert;
  }
  return out;
}

const TOL = 1e-9;
const gleich = (a, b) => {
  const leerA = a === null || a === undefined || (typeof a === "number" && Number.isNaN(a));
  const leerB = b === null || b === undefined || (typeof b === "number" && Number.isNaN(b));
  if (leerA || leerB) return leerA && leerB;
  if (typeof a === "number" && typeof b === "number") return Math.abs(a - b) <= TOL * Math.max(1, Math.abs(b));
  return a === b;
};

// Ist der Rohwert ein Grenzfall zwischen zwei Normzeilen?
function istGrenzfall(normen, version, zeile, rahmen) {
  if (zeile.raw === null || zeile.raw === undefined) return false;
  let raster = null;
  if (rahmen.frame === "age") {
    const s = normen.alter && normen.alter.skalen[`${zeile.level}|${zeile.scale}`];
    raster = s ? s.raw : null;
  } else {
    const d = normen.zellen.index.get([zeile.level, zeile.scale, rahmen.gender, rahmen.age_group].join("|"));
    raster = d ? d.raw : null;
  }
  if (!raster) return false;
  const abst = raster.map((r) => Math.abs(r - zeile.raw)).sort((a, b) => a - b);
  return abst.length > 1 && abst[1] - abst[0] < 1e-9;
}

const FELDER = ["n_items", "n_answered", "sum", "raw", "T", "T_lo", "T_hi", "pctl",
  "extrap", "approx", "flag_missing", "flag_none", "flag_extrap"];
const NORMFELDER = new Set(["T", "T_lo", "T_hi", "pctl", "extrap", "flag_extrap"]);

let geprueft = 0;
let fehler = 0;
let grenzfaelle = 0;
const meldungen = [];

for (const fall of ref.faelle) {
  const modus = fall.modus === "items" ? "items" : "summen";
  const eingabe = {
    version: fall.version, modus, rahmen: fall.rahmen, geschlecht: fall.geschlecht ?? "",
    alter: fall.alter ?? null, kodierung: fall.kodierung ?? 0,
  };
  if (modus === "items") { eingabe.antworten = antwortenAusR(fall.version, fall.items); eingabe.kodierung = 1; }
  else { eingabe.summen = fall.summen || {}; eingabe.fehlend = fall.fehlend || {}; }
  const normen = normenFuer(fall.version, fall.rahmen === "age");
  const js = auswerten(def, eingabe, normen);
  const r = fall.erwartet;

  const rr = r.rahmen;
  for (const k of ["frame", "gender", "age_group"]) {
    if (!gleich(js.rahmen[k], rr[k] ?? null)) {
      fehler++;
      meldungen.push(`Fall ${fall.id}: Bezugsgruppe ${k}: JS ${js.rahmen[k]} / R ${rr[k]}`);
    }
  }
  if ((rr.hinweise ?? 0) !== js.rahmen.hinweise.length) {
    fehler++;
    meldungen.push(`Fall ${fall.id}: Anzahl Hinweise JS ${js.rahmen.hinweise.length} / R ${rr.hinweise}`);
  }

  const gruppen = [["domaenen", js.domaenen, r.domaenen], ["gesamt", [js.gesamt], [r.gesamt]],
    ["facetten", js.facetten, r.facetten]];
  for (const [name, jsZeilen, rZeilen] of gruppen) {
    if (!rZeilen || rZeilen.length === 0) {
      if (jsZeilen && jsZeilen.length) { fehler++; meldungen.push(`Fall ${fall.id}: ${name} nur in JS`); }
      continue;
    }
    for (const rz of rZeilen) {
      const jz = (jsZeilen || []).find((z) => z.scale === rz.scale);
      geprueft++;
      if (!jz) { fehler++; meldungen.push(`Fall ${fall.id}: ${name}/${rz.scale} fehlt in JS`); continue; }
      const abw = FELDER.filter((f) => !gleich(jz[f], rz[f] ?? null));
      if (abw.length === 0) continue;
      const nurNorm = abw.every((f) => NORMFELDER.has(f));
      if (nurNorm && istGrenzfall(normen, fall.version, jz, js.rahmen)) { grenzfaelle++; continue; }
      fehler++;
      meldungen.push(`Fall ${fall.id} (${fall.version}, ${modus}, ${js.rahmen.frame}): ${name}/${rz.scale}: ` +
        abw.map((f) => `${f} JS ${jz[f]} / R ${rz[f]}`).join("; "));
    }
  }
}

console.log(`Referenz: ${ref.erzeugt_mit || datei}`);
console.log(`${ref.faelle.length} Fälle, ${geprueft} Skalenzeilen geprüft.`);
console.log(`Abweichungen: ${fehler}. Grenzfälle (Rohwert genau zwischen zwei Normzeilen): ${grenzfaelle}.`);
for (const m of meldungen.slice(0, 40)) console.log("  " + m);
if (meldungen.length > 40) console.log(`  ... und ${meldungen.length - 40} weitere`);
process.exit(fehler ? 1 : 0);
