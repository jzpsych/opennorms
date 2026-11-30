// normpipe.mjs – Übernahme von normpipe-Normtabellen:  node tests/normpipe.mjs
// Wandelt die synthetischen Testdaten in tests/fixtures/normpipe/ mit
// werkzeuge/normpipe_uebernehmen.py um und wertet sie mit dem Rechnerkern aus.
// Benötigt python3.

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import { auswerten, intervallArt, punktwertArt, prozentrangZu } from "../js/normen-kern.js";

const wurzel = join(dirname(fileURLToPath(import.meta.url)), "..");
const fix = join(wurzel, "tests", "fixtures", "normpipe");
const werkzeug = join(wurzel, "werkzeuge", "normpipe_uebernehmen.py");

let n = 0;
function pruefe(name, f) {
  f();
  n++;
  console.log("ok  " + name);
}

function umwandeln(...zusatz) {
  const args = [werkzeug, join(fix, "norm_tables.csv"), join(fix, "run_info.json"),
    "--instrument", join(fix, "instrument.json"), "--id", "normpipe", "--zitation", "Testdaten",
    "--version", "kurz", ...zusatz];
  return spawnSync("python3", args, { encoding: "utf8" });
}

const lauf = umwandeln("--skala", "gesamt");
assert.equal(lauf.status, 0, lauf.stderr);
const quelle = JSON.parse(lauf.stdout);
const def = { ...JSON.parse(readFileSync(join(fix, "instrument.json"), "utf8")), quellen: [quelle] };
const werte = (wert, wahl, d = def) => auswerten(d, { quelle: "normpipe", modus: "summe", wert, wahl });
const mitIntervall = (art) => {
  const l = umwandeln("--skala", "gesamt", "--intervall", art);
  assert.equal(l.status, 0, l.stderr);
  return { ...def, quellen: [JSON.parse(l.stdout)] };
};
const frau25 = { art: "geschlecht_alter", geschlecht: "w", alter: 25 };

pruefe("Gruppen: Gesamtnorm zuerst, Geschlecht × Alter mit ganzen Jahren, effektives n", () => {
  assert.deepEqual(quelle.bezugsgruppen, ["gesamt", "geschlecht_alter"]);
  assert.deepEqual(quelle.spalten, ["gesamt", "w_18_39", "w_40_x", "m_18_39", "m_40_x"]);
  assert.deepEqual(quelle.gruppen[1], { id: "w_18_39", name: "Frauen, 18–39 Jahre", name_en: "Women, 18–39 years", geschlecht: "w", alter: [18, 39], n_eff: 210 });
  assert.deepEqual(quelle.gruppen[2].alter, [40, null]);
  assert.equal(quelle.gruppen[2].name, "Frauen, ab 40 Jahre");
  assert.equal(quelle.gruppen[2].name_en, "Women, 40 years and older");
  assert.equal(quelle.gruppen[0].name_en, "Total sample");
});

pruefe("Rohwerte auf die Kodierung des Instruments verschoben (normpipe 0 bis 9 -> 3 bis 12)", () => {
  assert.deepEqual(quelle.zeilen.map((z) => z[0]), [3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  assert.equal(quelle.normpipe.verschiebung, 3);
});

pruefe("Kopfdaten: bayesianische Grundlage, Prozentrang nach Mittenkonvention, N und Herkunft", () => {
  assert.equal(quelle.grundlage, "bayes");
  assert.equal(quelle.prozentrang, "mitte");
  assert.equal(quelle.n, 800);
  assert.equal(quelle.stichprobe, "Normstichprobe, N = 800");
  assert.match(quelle.erzeugt_mit, /^normpipe 1\.0\.0 \(https:\/\/github\.com\/jzpsych\/normpipe\), Ausgabeformat 1, Konfiguration 0123456789ab/);
  assert.equal(punktwertArt(quelle), "mitte");
});

pruefe("Englische Fassung: jeder angezeigte Text auch als Feld_en, eigene Texte nur paarweise", () => {
  assert.equal(quelle.titel_en, "Norms computed with normpipe");
  assert.equal(quelle.stichprobe_en, "Norm sample, N = 800");
  assert.match(quelle.methode_en, /^Bayesian norms computed with normpipe/);
  assert.match(quelle.erzeugt_mit_en, /, output format 1, configuration 0123456789ab/);
  assert.match(quelle.intervall.erklaerung_en, /^normpipe mixes the posterior distributions/);
  const halb = umwandeln("--skala", "gesamt", "--stichprobe", "Online-Panel, N = 800");
  assert.equal(halb.status, 1);
  assert.match(halb.stderr, /--stichprobe und --stichprobe-en gehören zusammen/);
  const paar = umwandeln("--skala", "gesamt", "--stichprobe", "Online-Panel, N = 800", "--stichprobe-en", "Online panel, N = 800");
  assert.equal(paar.status, 0, paar.stderr);
  assert.equal(JSON.parse(paar.stdout).stichprobe_en, "Online panel, N = 800");
});

pruefe("Ein Intervall je Normgrundlage: integriert als Standard, kein Normband, keine Liste von Intervallarten", () => {
  assert.equal(intervallArt(quelle).typ, "integriert");
  assert.equal(quelle.intervall.je_spalte, true);
  assert.equal(quelle.intervalle, undefined);
  assert.equal(quelle.intervall_standard, undefined);
});

pruefe("Frau, 25 Jahre, Summe 7: T 50 mit integriertem Intervall [42,6; 57,9] und Prozentrang 50 aus der Tabelle", () => {
  const e = werte(7, frau25);
  assert.equal(e.gruppe.id, "w_18_39");
  assert.equal(e.ergebnis.status, "genau");
  assert.equal(e.ergebnis.wert, 50);
  assert.deepEqual(e.ergebnis.intervall, { unten: 42.6, oben: 57.9, niveau: 95, typ: "integriert" });
  assert.equal(e.ergebnis.prozentrang, 50);
  assert.deepEqual(prozentrangZu(quelle, e.ergebnis), { status: "genau", wert: 50, herkunft: "tabelle" });
  assert.equal(e.ergebnis.extrapoliert, undefined);
});

pruefe("--intervall individuell übernimmt T_cond [43; 57,5], --intervall keines nur Punktwerte", () => {
  assert.deepEqual(werte(7, frau25, mitIntervall("individuell")).ergebnis.intervall, { unten: 43, oben: 57.5, niveau: 95, typ: "individuell" });
  const ohne = mitIntervall("keines");
  assert.equal(ohne.quellen[0].intervall, undefined);
  const e = werte(7, frau25, ohne).ergebnis;
  assert.equal(e.wert, 50);
  assert.equal(e.intervall, undefined);
});

pruefe("Intervalle je Bezugsgruppe: Mann, 70 Jahre, Summe 7 -> T 55 [47,6; 62,9]; Gesamtnorm -> T 52,5", () => {
  const m = werte(7, { art: "geschlecht_alter", geschlecht: "m", alter: 70 });
  assert.equal(m.gruppe.id, "m_40_x");
  assert.equal(m.ergebnis.wert, 55);
  assert.deepEqual(m.ergebnis.intervall, { unten: 47.6, oben: 62.9, niveau: 95, typ: "integriert" });
  assert.equal(werte(7, { art: "gesamt" }).ergebnis.wert, 52.5);
});

pruefe("Extrapolationsmarke aus normpipe an den Rändern; unter 18 Jahren keine Gruppe", () => {
  assert.equal(werte(3, frau25).ergebnis.extrapoliert, true);
  assert.equal(werte(12, frau25).ergebnis.extrapoliert, true);
  assert.match(werte(7, { art: "geschlecht_alter", geschlecht: "w", alter: 17 }).fehler.gruppe, /keine Normgruppe/);
});

pruefe("Fehler: unbekannte Skala, unpassender Rohwertbereich", () => {
  const a = umwandeln("--skala", "gibtsnicht");
  assert.equal(a.status, 1);
  assert.match(a.stderr, /Vorhanden: kurz\/andere, kurz\/gesamt/);
  const b = umwandeln("--skala", "andere");
  assert.equal(b.status, 1);
  assert.match(b.stderr, /Rohwertbereich passt nicht: normpipe 0 bis 3, Instrument 3 bis 12/);
});

console.log(`\n${n} Prüfungen bestanden.`);
