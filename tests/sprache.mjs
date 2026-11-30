// sprache.mjs – Prüfungen der englischen Fassung:  node tests/sprache.mjs
//
// 1. Zu jedem t("…") in js/*.js gibt es einen Eintrag in js/englisch.js mit
//    denselben Platzhaltern; kein Eintrag ist verwaist.
// 2. Jede Normdatei nennt jeden angezeigten Text auch auf Englisch (Feld_en).
// 3. daten/pid5/texte_de.json und texte_en.json haben dieselben Schlüssel und
//    Platzhalter; skalen.json benennt alle Skalen in beiden Sprachen.
// 4. Die Meldungen des Normkerns erscheinen auf Englisch, ohne Warnung.

import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import EN from "../js/englisch.js";
import { setzeSprache, t, feld, SPRACHNEUTRAL } from "../js/sprache.js";
import { werteItemsAus } from "../js/normen-kern.js";

const wurzel = join(dirname(fileURLToPath(import.meta.url)), "..");
const lies = (...teile) => readFileSync(join(wurzel, ...teile), "utf8");
const json = (...teile) => JSON.parse(lies(...teile));

let n = 0;
function pruefe(name, f) {
  f();
  n++;
  console.log("ok  " + name);
}

const platzhalter = (s) => [...new Set([...String(s).matchAll(/\{(\w+)\}/g)].map((m) => m[1]))].sort();

// --- 1. Wörterbuch --------------------------------------------------------

// Zeilen, die mit // beginnen, sind Kommentare
const ohneKommentare = (text) => text.split("\n").filter((z) => !z.trim().startsWith("//")).join("\n");
const quellen = readdirSync(join(wurzel, "js")).filter((d) => d.endsWith(".js") && !["englisch.js", "sprache.js"].includes(d));
const verwendet = new Map();
for (const datei of quellen) {
  const text = ohneKommentare(lies("js", datei));
  for (const m of text.matchAll(/(?<![\w.$])t\(\s*("(?:[^"\\]|\\.)*"|`(?:[^`\\$]|\\.)*`)/g)) {
    const lit = m[1];
    const s = lit.startsWith('"') ? JSON.parse(lit) : lit.slice(1, -1);
    if (!verwendet.has(s)) verwendet.set(s, new Set());
    verwendet.get(s).add(datei);
  }
  pruefe(`${datei}: t() nur mit festen Texten`, () => {
    const ohne = [...text.matchAll(/(?<![\w.$])t\(\s*(?!["`])([^)]{0,40})/g)].map((m) => m[1]);
    assert.deepEqual(ohne, [], "t() mit Variable: der Text lässt sich nicht prüfen");
    const vorlagen = [...text.matchAll(/(?<![\w.$])t\(\s*`[^`]*\$\{/g)];
    assert.equal(vorlagen.length, 0, "t() mit ${…}: Werte als Platzhalter übergeben");
  });
}

pruefe(`Wörterbuch: alle ${verwendet.size} Texte übersetzt`, () => {
  const fehlend = [...verwendet.keys()].filter((s) => !Object.hasOwn(EN, s));
  assert.deepEqual(fehlend, []);
});

pruefe("Wörterbuch: keine verwaisten Einträge", () => {
  const verwaist = Object.keys(EN).filter((s) => !verwendet.has(s));
  assert.deepEqual(verwaist, []);
});

pruefe("Wörterbuch: Platzhalter stimmen überein", () => {
  const falsch = Object.entries(EN).filter(([de, en]) => platzhalter(de).join() !== platzhalter(en).join());
  assert.deepEqual(falsch, []);
});

pruefe("Wörterbuch: keine leeren oder unveränderten Sätze", () => {
  const leer = Object.entries(EN).filter(([, en]) => typeof en !== "string" || !en.trim());
  assert.deepEqual(leer, []);
  // ein unveränderter Satz ist meist vergessen (Wörter wie „Items“ dürfen gleich bleiben)
  const gleich = Object.entries(EN).filter(([de, en]) => de === en && de.split(" ").length > 2);
  assert.deepEqual(gleich, []);
});

// --- 2. Normdateien -------------------------------------------------------

// angezeigte Texte; „name“ der Datei selbst wird nicht angezeigt
const ANGEZEIGT = ["bezeichnung", "erklaerung", "hinweis", "name", "titel", "grund", "methode", "stichprobe", "fundstelle", "erzeugt_mit"];

function fehlendeFelder(objekt, pfad, liste) {
  if (Array.isArray(objekt)) {
    objekt.forEach((o, i) => fehlendeFelder(o, `${pfad}[${i}]`, liste));
  } else if (objekt && typeof objekt === "object") {
    for (const [k, v] of Object.entries(objekt)) {
      if (pfad && ANGEZEIGT.includes(k) && typeof v === "string" && v.trim()) {
        const en = objekt[k + "_en"];
        if (typeof en !== "string" || !en.trim()) liste.push(`${pfad}.${k}`);
      }
      if (k.endsWith("_en") && !Object.hasOwn(objekt, k.slice(0, -3))) liste.push(`${pfad}.${k} ohne deutsches Feld`);
      if (typeof v === "object") fehlendeFelder(v, `${pfad}.${k}`, liste);
    }
  }
  return liste;
}

for (const datei of readdirSync(join(wurzel, "daten", "normen")).filter((d) => d.endsWith(".json"))) {
  pruefe(`${datei}: englische Felder vollständig`, () => {
    const def = json("daten", "normen", datei);
    assert.deepEqual(fehlendeFelder(def, "", []), []);
    for (const k of SPRACHNEUTRAL) assert.ok(!ANGEZEIGT.includes(k));
  });
}

// --- 3. PID-5 -------------------------------------------------------------

function blaetter(o, pfad = "", liste = new Map()) {
  if (Array.isArray(o) || (o && typeof o === "object")) {
    for (const [k, v] of Object.entries(o)) blaetter(v, `${pfad}.${k}`, liste);
  } else {
    liste.set(pfad, o);
  }
  return liste;
}

pruefe("PID-5-Texte: gleiche Schlüssel und Platzhalter in beiden Sprachen", () => {
  const de = blaetter(json("daten", "pid5", "texte_de.json"));
  const en = blaetter(json("daten", "pid5", "texte_en.json"));
  assert.deepEqual([...en.keys()].sort(), [...de.keys()].sort());
  const falsch = [...de].filter(([k, v]) => platzhalter(v).join() !== platzhalter(en.get(k)).join()).map(([k]) => k);
  assert.deepEqual(falsch, []);
  const leer = [...en].filter(([, v]) => typeof v === "string" && !v.trim()).map(([k]) => k);
  assert.deepEqual(leer, []);
});

pruefe("PID-5-Skalen: Bezeichnungen auf Deutsch und Englisch", () => {
  const { bezeichnungen } = json("daten", "pid5", "skalen.json");
  const de = blaetter(bezeichnungen.de);
  const en = blaetter(bezeichnungen.en);
  assert.deepEqual([...en.keys()].sort(), [...de.keys()].sort());
});

// --- 4. Meldungen auf Englisch ---------------------------------------------

pruefe("Normkern: englische Meldungen ohne Warnung", () => {
  const warnungen = [];
  const warn = console.warn;
  console.warn = (m) => warnungen.push(m);
  try {
    setzeSprache("en");
    assert.equal(t("Der Summenwert liegt zwischen {min} und {max}.", { min: 12, max: 48 }), "The sum score must be between 12 and 48.");
    assert.equal(t("{von} bis {bis}", { von: 1, bis: 4 }), "1 to 4");
    // Stichwort vor dem Strich: eigene Übersetzung, nicht angezeigt
    assert.equal(t("Skala|stark erhöht"), "severe");
    assert.equal(t("stark erhöht"), "severely elevated");
    assert.equal(feld({ titel: "Publizierte Normen", titel_en: "Published norms" }, "titel"), "Published norms");
    assert.equal(feld({ kurz: "Spitzer et al. (2021)" }, "kurz"), "Spitzer et al. (2021)");
    const def = json("daten", "normen", "lpfs-bf.json");
    const antworten = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [i + 1, "2"]));
    assert.equal(werteItemsAus(def, { ...antworten, 1: "5" }).fehler, "Invalid entry for item 1 (allowed: 1 to 4).");
    assert.deepEqual(werteItemsAus(def, antworten).subskalen.map((s) => s.name), ["Self", "Interpersonal"]);
    assert.deepEqual(warnungen, []);
    // ein fehlender Text bleibt deutsch und wird gemeldet
    assert.equal(t("Diesen Text gibt es nicht."), "Diesen Text gibt es nicht.");
    assert.equal(warnungen.length, 1);
    setzeSprache("de");
    assert.equal(t("Der Summenwert liegt zwischen {min} und {max}.", { min: 12, max: 48 }), "Der Summenwert liegt zwischen 12 und 48.");
    assert.equal(t("Skala|stark erhöht"), "stark erhöht");
  } finally {
    console.warn = warn;
    setzeSprache("de");
  }
});

console.log(`\n${n} Prüfungen bestanden.`);
