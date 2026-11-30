// einheit.mjs – schnelle Prüfungen ohne R:  node tests/einheit.mjs
// Erwartete Werte stammen direkt aus den Normtabellen (Zeilennummern angegeben).

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { auswerten, zellnormenAus, altersnormenAus, mittelR, rundeR1, leseCSV } from "../js/pid5-kern.js";

const wurzel = join(dirname(fileURLToPath(import.meta.url)), "..");
const lies = (...p) => readFileSync(join(wurzel, "daten", "pid5", ...p), "utf8");
const def = JSON.parse(lies("skalen.json"));
const normen = (v, alter = false) => ({
  zellen: zellnormenAus(lies("normen", `norms_${v}.csv`)),
  alter: alter ? altersnormenAus(JSON.parse(lies("normen", `alter_${v}.json`))) : null,
});
const zeile = (erg, skala) => [...erg.domaenen, erg.gesamt, ...(erg.facetten || [])].find((z) => z.scale === skala);

let n = 0;
function pruefe(name, f) {
  f();
  n++;
  console.log("ok  " + name);
}

pruefe("Mittelwert wie R (korrekt gerundet)", () => {
  assert.equal(mittelR([0.1, 0.2, 0.3]), 0.2);
  assert.equal(mittelR([2 / 7, 5 / 9, 1 / 3]), 0.3915343915343915);
  assert.equal(mittelR([1 / 3, 2 / 3, 1]), 0.6666666666666666);
});

pruefe("Runden auf eine Stelle wie R", () => {
  assert.equal(rundeR1(54.1 - (53.6 - 47.6)), 48.1);
  assert.equal(rundeR1(0.25), 0.2);
  assert.equal(rundeR1(0.35), 0.3); // 0.35 liegt binär knapp unter 0.35
});

pruefe("CSV mit Anführungszeichen", () => {
  const z = leseCSV('a,b\n1,"[18,35)"\n');
  assert.equal(z[0].b, "[18,35)");
});

pruefe("PID-5-BF, Summen 0..3: Antagonismus 1 -> T 51.1 (norms_bf.csv Z. 3)", () => {
  const e = auswerten(def, { version: "bf", modus: "summen", kodierung: 0, rahmen: "overall",
    summen: { negative_affectivity: 0, detachment: 0, antagonism: 1, disinhibition: 0, psychoticism: 0 } }, normen("bf"));
  const z = zeile(e, "antagonism");
  assert.equal(z.raw, 0.2);
  assert.deepEqual([z.T, z.T_lo, z.T_hi, z.pctl], [51.1, 47, 59.7, 0.5419]);
});

pruefe("PID-5-BF, Summen 1..4, Frauen 18–34: Neg. Affektivität 12 -> T 54.8 (Z. 457)", () => {
  const e = auswerten(def, { version: "bf", modus: "summen", kodierung: 1, rahmen: "cell", geschlecht: "f", alter: 25,
    summen: { negative_affectivity: 12, detachment: 5, antagonism: 5, disinhibition: 5, psychoticism: 5 } }, normen("bf"));
  const z = zeile(e, "negative_affectivity");
  assert.equal(z.raw, 1.4);
  assert.deepEqual([z.T, z.T_lo, z.T_hi], [54.8, 43.6, 64]);
  assert.equal(e.rahmen.age_group, "[18,35)");
});

pruefe("PID-5 Items: Umpolung (Items 30 und 155) und Anhedonie 1.0 -> T 52.8 (norms_full.csv Z. 13555)", () => {
  const antworten = {};
  for (const k of [1, 23, 26, 124, 157, 189]) antworten[k] = 1;
  for (const k of [30, 155]) antworten[k] = 2; // umgepolt: 3 - 2 = 1
  const e = auswerten(def, { version: "full", modus: "items", kodierung: 0, rahmen: "overall", antworten }, normen("full"));
  const z = zeile(e, "anhedonia");
  assert.equal(z.n_answered, 8);
  assert.equal(z.raw, 1);
  assert.equal(z.T, 52.8);
  assert.equal(zeile(e, "withdrawal").flag_none, true);
});

pruefe("PID-5 Summen: Gesamtwert 0.5 bei Männern ab 65 -> T 41.2 (Z. 22170)", () => {
  const summen = {};
  let rest = 110;
  for (const [f, items] of Object.entries(def.instrumente.full.facetten)) {
    summen[f] = Math.floor(items.length / 2);
    rest -= summen[f];
  }
  for (const [f, items] of Object.entries(def.instrumente.full.facetten)) {
    if (rest > 0 && items.length % 2 === 1) { summen[f] += 1; rest--; }
  }
  const e = auswerten(def, { version: "full", modus: "summen", kodierung: 0, rahmen: "cell", geschlecht: "m", alter: 70, summen },
    normen("full"));
  assert.equal(e.gesamt.raw, 0.5);
  assert.equal(e.gesamt.T, 41.2);
});

pruefe("Altersgenaue Normen mit übertragenem Intervall (Frauen, 30 Jahre)", () => {
  const e = auswerten(def, { version: "bf", modus: "summen", kodierung: 0, rahmen: "age", geschlecht: "f", alter: 30,
    summen: { negative_affectivity: 0, detachment: 0, antagonism: 2, disinhibition: 0, psychoticism: 0 } }, normen("bf", true));
  const z = zeile(e, "antagonism");
  assert.deepEqual([z.T, z.T_lo, z.T_hi, z.approx], [54.1, 48.1, 62.3, true]);
});

pruefe("Alter über 85 nutzt die Normen für 85 Jahre", () => {
  const e = auswerten(def, { version: "bf", modus: "summen", kodierung: 0, rahmen: "age", geschlecht: "f", alter: 110,
    summen: { negative_affectivity: 0, detachment: 0, antagonism: 2, disinhibition: 0, psychoticism: 0 } }, normen("bf", true));
  const z = zeile(e, "antagonism");
  assert.deepEqual([z.T, z.T_lo, z.T_hi], [59.6, 51.5, 67.6]);
});

pruefe("Rückfall auf Gesamtbevölkerung bei Geschlecht divers bzw. fehlendem Alter", () => {
  const s = { negative_affectivity: 0, detachment: 0, antagonism: 1, disinhibition: 0, psychoticism: 0 };
  const e1 = auswerten(def, { version: "bf", modus: "summen", rahmen: "cell", geschlecht: "d", alter: 40, summen: s }, normen("bf"));
  assert.equal(e1.rahmen.frame, "overall");
  assert.deepEqual(e1.rahmen.hinweise, ["frame_fallback_gender"]);
  const e2 = auswerten(def, { version: "bf", modus: "summen", rahmen: "age", geschlecht: "f", alter: null, summen: s }, normen("bf", true));
  assert.deepEqual(e2.rahmen.hinweise, ["frame_fallback_age"]);
});

pruefe("Fehlende Items: Kennzeichnung unter 80 %", () => {
  const e = auswerten(def, { version: "bf", modus: "summen", kodierung: 0, rahmen: "overall",
    summen: { negative_affectivity: 3, detachment: 0, antagonism: 0, disinhibition: 0, psychoticism: 0 },
    fehlend: { negative_affectivity: 2 } }, normen("bf"));
  const z = zeile(e, "negative_affectivity");
  assert.equal(z.n_answered, 3);
  assert.equal(z.raw, 1);
  assert.equal(z.flag_missing, true);
});

console.log(`\n${n} Prüfungen bestanden.`);
