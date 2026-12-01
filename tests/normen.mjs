// normen.mjs – Prüfungen der publizierten Normtabellen:  node tests/normen.mjs
// Erwartete Werte sind direkt aus den Artikeln abgelesen (Tabelle angegeben).

import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { auswerten, bildeRohwert, bestimmeGruppe, schlageNach, runde, leseZahl, bereich, itemPlan, werteItemsAus, intervallArt, INTERVALLTYPEN, punktwertArt, prozentrangAusT, prozentrangZu } from "../js/normen-kern.js";

const wurzel = join(dirname(fileURLToPath(import.meta.url)), "..");
const ordner = join(wurzel, "daten", "normen");
const lade = (name) => JSON.parse(readFileSync(join(ordner, name), "utf8"));

let n = 0;
function pruefe(name, f) {
  f();
  n++;
  console.log("ok  " + name);
}

const ergebnis = (def, quelle, modus, wert, wahl) => auswerten(def, { quelle, modus, wert, wahl });

// --- Aufbau aller Dateien -------------------------------------------------

for (const datei of readdirSync(ordner).filter((d) => d.endsWith(".json"))) {
  pruefe(`${datei}: Aufbau und monotone Spalten`, () => {
    const def = lade(datei);
    assert.ok(def.instrument && def.rohwert && def.quellen.length > 0);
    for (const q of def.quellen) {
      assert.ok(q.id && q.titel && q.zitation, `${q.id}: Pflichtfelder`);
      if (q.verfuegbar === false) {
        assert.ok(q.grund && Array.isArray(q.anker));
        continue;
      }
      assert.equal(new Set(q.spalten).size, q.spalten.length);
      for (const s of q.spalten) assert.ok(q.gruppen.some((g) => g.id === s), `Gruppe ${s} beschrieben`);
      for (const z of q.zeilen) assert.equal(z.length, q.spalten.length + 1, `Zeile ${z[0]}`);
      // höchstens ein Intervall je Normgrundlage, mit bekanntem Typ
      assert.equal(q.intervalle, undefined, `${q.id}: keine Liste von Intervallen`);
      if (q.intervall) {
        assert.ok(INTERVALLTYPEN.includes(intervallArt(q).typ), `${q.id}: Intervalltyp ${q.intervall.typ}`);
        assert.equal(q.intervall.werte.length, q.zeilen.length, "ein Intervallwert je Zeile");
        if (q.intervall.je_spalte) for (const w of q.intervall.werte) assert.equal(w.length, q.spalten.length, `${q.id}: Intervall je Gruppe`);
        else assert.equal(q.spalten.length, 1, "Intervalle ohne je_spalte nur bei einspaltigen Tabellen");
        if (q.intervall.art === "grenzen" && !q.intervall.je_spalte) {
          q.zeilen.forEach((z, i) => {
            const [u, o] = q.intervall.werte[i];
            assert.ok(u <= z[1] && z[1] <= o, `Intervall umschließt Zeile ${z[0]}`);
          });
        }
      }
      assert.ok(["verteilung", "modell", "gemeinsame_metrik", "bayes"].includes(q.grundlage), `${q.id}: Grundlage`);
      // Bei T-Werten aus einer Verteilung steht fest, wie der Punktwert entsteht
      if (q.kennwert === "T" && (q.grundlage === "verteilung" || q.grundlage === "bayes")) {
        assert.ok(["kumulativ", "mitte"].includes(q.prozentrang) || q.transformation === "linear", `${q.id}: Prozentrangkonvention oder lineare Transformation angegeben`);
      }
      const ersteSpalte = q.zeilen.map((z) => z[0]);
      assert.deepEqual(ersteSpalte, [...ersteSpalte].sort((a, b) => a - b), "erste Spalte aufsteigend");
      // innerhalb jeder Gruppe: höherer Rohwert -> kein niedrigerer Normwert
      q.spalten.forEach((_, i) => {
        const w = q.zeilen.map((z) => z[i + 1]).filter((x) => x !== null);
        for (let k = 1; k < w.length; k++) assert.ok(w[k] >= w[k - 1], `${q.spalten[i]} monoton bei Zeile ${k}`);
      });
    }
  });
}

// --- Itemeingabe: Aufbau und Beispielwerte ---------------------------------

for (const datei of readdirSync(ordner).filter((d) => d.endsWith(".json"))) {
  pruefe(`${datei}: Itemeingabe vollständig, Beispielwerte gültig und auswertbar`, () => {
    const def = lade(datei);
    const ie = def.rohwert.itemeingabe;
    assert.ok(ie, "Itemeingabe hinterlegt");
    const plan = itemPlan(def);
    const nummern = plan.items.map((it) => it.nr);
    assert.equal(nummern.length, def.rohwert.items, "so viele Items wie im Rohwert");
    assert.equal(new Set(nummern).size, nummern.length, "jede Itemnummer einmal");
    for (const nr of ie.umgepolt ?? []) assert.ok(nummern.includes(nr), `umgepoltes Item ${nr} vorhanden`);
    for (const sub of ie.subskalen ?? []) for (const nr of sub.items) assert.ok(nummern.includes(nr), `${sub.id}: Item ${nr}`);
    for (const b of ie.bloecke) if (b.punkte) assert.equal(b.punkte.length, b.werte[1] - b.werte[0] + 1, "eine Punktzahl je Eingabe");
    assert.deepEqual(Object.keys(ie.beispiel).map(Number).sort((a, b) => a - b), [...nummern].sort((a, b) => a - b), "Beispiel für jedes Item");
    const w = werteItemsAus(def, ie.beispiel);
    assert.equal(w.fehler, undefined, w.fehler);
    const q = def.quellen.find((x) => x.bezugsgruppen?.includes("gesamt"));
    const e = auswerten(def, { quelle: q.id, modus: "items", antworten: ie.beispiel, wahl: { art: "gesamt" } });
    assert.equal(e.fehler, undefined, JSON.stringify(e.fehler));
    assert.ok(["genau", "zwischen"].includes(e.ergebnis.status), `Beispiel liegt in der Tabelle (${e.ergebnis.status})`);
  });
}

const alle = (nummern, wert) => Object.fromEntries(nummern.map((nr) => [nr, String(wert)]));
const bis = (n) => Array.from({ length: n }, (_, i) => i + 1);

pruefe("Itemeingabe LPFS-BF 2.0: Summe und Subskalen Selbst (1–6) und Interpersonal (7–12)", () => {
  const def = lade("lpfs-bf.json");
  const w = werteItemsAus(def, def.rohwert.itemeingabe.beispiel);
  assert.equal(w.summe, 29);
  assert.deepEqual(w.subskalen.map((s) => [s.id, s.roh, s.min, s.max]), [["selbst", 15, 6, 24], ["interpersonal", 14, 6, 24]]);
  assert.equal(werteItemsAus(def, alle(bis(12), 4)).summe, 48);
});
pruefe("Itemeingabe: ungültige, fehlende und leere Antworten", () => {
  const def = lade("lpfs-bf.json");
  assert.equal(werteItemsAus(def, { ...alle(bis(12), 2), 1: "5" }).fehler, "Ungültige Eingabe bei Item 1 (erlaubt: 1 bis 4).");
  assert.match(werteItemsAus(def, { ...alle(bis(12), 2), 3: "2,5" }).fehler, /^Ungültige Eingabe bei Item 3 /);
  const teil = werteItemsAus(def, alle(bis(10), 2));
  assert.match(teil.fehler, /^Es fehlen Antworten bei Item 11, 12\./);
  assert.equal(teil.summe, null);
  assert.equal(werteItemsAus(def, {}).fehler, "leer");
  const e = auswerten(def, { quelle: "spitzer2021", modus: "items", antworten: alle(bis(10), 2), wahl: { art: "gesamt" } });
  assert.match(e.fehler.items, /Item 11, 12/);
});
pruefe("Itemeingabe SEFP-S: 12 adaptive Items umgepolt, Bereichsmittelwerte", () => {
  const def = lade("sefp-s.json");
  const w = werteItemsAus(def, alle(bis(80), 1));
  assert.equal(w.summe, 68 * 1 + 12 * 4);
  assert.deepEqual(w.subskalen.map((s) => [s.name, s.roh]),
    [["Identität", 1.39], ["Selbststeuerung", 1.43], ["Empathie", 1.56], ["Nähe", 1.45]]);
  assert.equal(werteItemsAus(def, alle(bis(80), 4)).summe, 68 * 4 + 12 * 1);
  const e = auswerten(def, { quelle: "gemeinsame_metrik", modus: "items", antworten: alle(bis(80), 1), wahl: { art: "gesamt" } });
  assert.equal(e.roh, 1.45);
});
pruefe("Itemeingabe SASPD: Position der angekreuzten Aussage 1 bis 4 -> 0 bis 3 Punkte", () => {
  const def = lade("saspd.json");
  assert.equal(werteItemsAus(def, alle(bis(9), 1)).summe, 0);
  assert.equal(werteItemsAus(def, alle(bis(9), 4)).summe, 27);
  assert.equal(werteItemsAus(def, def.rohwert.itemeingabe.beispiel).summe, 9);
});
pruefe("Itemeingabe PDS-ICD-11: bipolare Items 2-1-0-1-2, unipolare 0-1-2-3, Summe 0 bis 32", () => {
  const def = lade("pds-icd11.json");
  assert.equal(werteItemsAus(def, alle(bis(14), 1)).summe, 20);
  assert.equal(werteItemsAus(def, alle(bis(14), 3)).summe, 8);
  assert.equal(werteItemsAus(def, { ...alle(bis(10), 5), ...alle([11, 12, 13, 14], 4) }).summe, 32);
  assert.equal(werteItemsAus(def, { ...alle(bis(14), 2), 11: "5" }).fehler, "Ungültige Eingabe bei Item 11 (erlaubt: 1 bis 4).");
  const e = auswerten(def, { quelle: "zimmermann2023_grm", modus: "items", antworten: { ...alle(bis(10), 5), ...alle([11, 12, 13, 14], 4) }, wahl: { art: "gesamt" } });
  assert.equal(e.ergebnis.wert, 90);
});
pruefe("Itemeingabe RFQ-6 (Items 1, 2, 3, 5, 6, 8) und IPO-16: Mittelwert aus der Summe", () => {
  const rfq = lade("rfq.json");
  assert.deepEqual(itemPlan(rfq).items.map((it) => it.nr), [1, 2, 3, 5, 6, 8]);
  assert.equal(auswerten(rfq, { quelle: "spitzer2021", modus: "items", antworten: alle([1, 2, 3, 5, 6, 8], 7), wahl: { art: "gesamt" } }).roh, 7);
  const ipo = lade("ipo16.json");
  assert.equal(auswerten(ipo, { quelle: "gemeinsame_metrik", modus: "items", antworten: alle(bis(16), 3), wahl: { art: "gesamt" } }).roh, 3);
});
pruefe("Intervall: Angabe ohne Typ gilt als „individuell“, Tabellen ohne Intervall haben keines", () => {
  const saspd = lade("saspd.json");
  assert.equal(intervallArt(saspd.quellen[0]).typ, "individuell");
  assert.equal(intervallArt({ intervall: { art: "grenzen", niveau: 95, werte: [] } }).typ, "individuell");
  assert.equal(intervallArt(lade("lpfs-bf.json").quellen[0]), null);
});

pruefe("Punktwertart je Normgrundlage: kumulativ, modellbasiert, Prozentrangtabelle", () => {
  const art = (datei, id) => punktwertArt(lade(datei).quellen.find((q) => q.id === id));
  assert.equal(art("lpfs-bf.json", "spitzer2021"), "kumulativ");
  assert.equal(art("ipo16.json", "zimmermann2015"), "kumulativ");
  assert.equal(art("ipo16.json", "gemeinsame_metrik"), "modell");
  assert.equal(art("ipo16.json", "normpipe"), "mitte");
  assert.equal(art("pds-icd11.json", "zimmermann2023_grm"), "modell");
  assert.equal(art("rfq.json", "spitzer2021"), "prozentrang");
  assert.equal(punktwertArt({ kennwert: "T", grundlage: "verteilung", transformation: "linear" }), "linear");
  assert.equal(punktwertArt({ kennwert: "T", grundlage: "bayes", prozentrang: "mitte" }), "mitte");
});

pruefe("Prozentrang aus dem T-Wert über die Normalverteilung", () => {
  const nahe = (a, b) => assert.ok(Math.abs(a - b) < 0.01, `${a} statt ${b}`);
  nahe(prozentrangAusT(50), 50);
  nahe(prozentrangAusT(60), 84.13);
  nahe(prozentrangAusT(70), 97.72);
  nahe(prozentrangAusT(30), 2.28);
  nahe(prozentrangAusT(65), 93.32);
});

pruefe("Prozentrang zum Ergebnis: umgerechnet bei T-Tabellen, aus der Tabelle bei normpipe, keiner bei linearen T-Werten", () => {
  const lpfs = lade("lpfs-bf.json");
  const q = lpfs.quellen.find((x) => x.id === "spitzer2021");
  const e = schlageNach(q, "gesamt", q.zeilen[10][0]);
  const pr = prozentrangZu(q, e);
  assert.equal(pr.status, "genau");
  assert.equal(pr.herkunft, "umgerechnet");
  assert.ok(Math.abs(pr.wert - prozentrangAusT(e.wert)) < 1e-12);
  assert.deepEqual(prozentrangZu({ kennwert: "T", grundlage: "bayes", prozentrang: "mitte" }, { status: "genau", wert: 50, prozentrang: 48.2 }),
    { status: "genau", wert: 48.2, herkunft: "tabelle" });
  assert.equal(prozentrangZu({ kennwert: "T", grundlage: "verteilung", transformation: "linear" }, { status: "genau", wert: 60 }), null);
  assert.equal(prozentrangZu(lade("rfq.json").quellen[0], { status: "genau", von: 50, bis: 50 }), null);
  const z = prozentrangZu(q, { status: "zwischen", unten: { roh: 1, wert: 50 }, oben: { roh: 2, wert: 60 } });
  assert.equal(z.status, "zwischen");
  assert.ok(Math.abs(z.von - 50) < 0.01 && Math.abs(z.bis - 84.13) < 0.01);
  const u = prozentrangZu(q, { status: "ueber", grenze: { roh: 9, wert: 80 } });
  assert.equal(u.status, "ueber");
  assert.ok(u.grenze > 99.8);
});

// --- Hilfsfunktionen ------------------------------------------------------

pruefe("Runden und Zahlen lesen", () => {
  assert.equal(runde(37 / 16, 2), 2.31);
  assert.equal(runde(38 / 16, 2), 2.38);
  assert.equal(runde(18 / 16, 2), 1.13);
  assert.equal(runde(13 / 6, 2), 2.17);
  assert.equal(leseZahl("2,31"), 2.31);
  assert.equal(leseZahl(" 17 "), 17);
  assert.equal(leseZahl(""), null);
  assert.ok(Number.isNaN(leseZahl("2,3,1")));
  assert.deepEqual([bereich(59), bereich(60), bereich(65), bereich(70)], [null, "leicht", "maessig", "stark"]);
});

// --- LPFS-BF 2.0 (Spitzer et al., 2021, Tab. 5) ----------------------------

const lpfs = lade("lpfs-bf.json");
pruefe("LPFS-BF: Gesamtwert 15 -> T 50, 33 -> T 70 (Tab. 5; Text nennt T50 = 15, T70 = 33)", () => {
  const g = { art: "gesamt" };
  assert.equal(ergebnis(lpfs, "spitzer2021", "summe", 15, g).ergebnis.wert, 50);
  assert.equal(ergebnis(lpfs, "spitzer2021", "summe", 33, g).ergebnis.wert, 70);
});
pruefe("LPFS-BF: Männer 41 -> T 82, Frauen 41 -> T 76 (Tab. 5)", () => {
  assert.equal(ergebnis(lpfs, "spitzer2021", "summe", 41, { art: "geschlecht", geschlecht: "m" }).ergebnis.wert, 82);
  assert.equal(ergebnis(lpfs, "spitzer2021", "summe", 41, { art: "geschlecht", geschlecht: "w" }).ergebnis.wert, 76);
});
pruefe("LPFS-BF: 39 fehlt in der Tabelle -> zwischen 38 (T 76) und 40 (T 78)", () => {
  const e = ergebnis(lpfs, "spitzer2021", "summe", 39, { art: "gesamt" }).ergebnis;
  assert.deepEqual(e, { status: "zwischen", unten: { roh: 38, wert: 76 }, oben: { roh: 40, wert: 78 } });
});
pruefe("LPFS-BF: 48 -> oberhalb der letzten Zeile (46, T 82)", () => {
  const e = ergebnis(lpfs, "spitzer2021", "summe", 48, { art: "gesamt" }).ergebnis;
  assert.deepEqual(e, { status: "ueber", grenze: { roh: 46, wert: 82 } });
});
pruefe("LPFS-BF: ungültige Eingaben", () => {
  assert.match(bildeRohwert(lpfs, { modus: "summe", wert: 11 }).fehler, /zwischen 12 und 48/);
  assert.match(bildeRohwert(lpfs, { modus: "summe", wert: 20.5 }).fehler, /ganze Zahl/);
  assert.equal(bildeRohwert(lpfs, { modus: "summe", wert: null }).fehler, "leer");
  assert.ok(ergebnis(lpfs, "spitzer2021", "summe", 20, { art: "geschlecht" }).fehler.gruppe);
});
pruefe("LPFS-BF nach Alter und Geschlecht: Frauen 41–50, 30 -> T 66 (Tab. 6); Männer unter 21, 12 -> T 40 (Tab. 7)", () => {
  const w = ergebnis(lpfs, "spitzer2021", "summe", 30, { art: "geschlecht_alter", geschlecht: "w", alter: 45 });
  assert.equal(w.gruppe.id, "w_41_50");
  assert.equal(w.gruppe.n, 218);
  assert.equal(w.ergebnis.wert, 66);
  const m = ergebnis(lpfs, "spitzer2021", "summe", 12, { art: "geschlecht_alter", geschlecht: "m", alter: 19 });
  assert.equal(m.gruppe.id, "m_u21");
  assert.equal(m.ergebnis.wert, 40);
});
pruefe("LPFS-BF Tab. 6/7: Spalten enden beim höchsten Wert der Gruppe (Frauen 41–50: 41 -> T 76; Männer 61–70: 46 -> T 76)", () => {
  const q = lpfs.quellen[0];
  assert.deepEqual(schlageNach(q, "w_41_50", 44), { status: "ueber", grenze: { roh: 41, wert: 76 } });
  assert.equal(schlageNach(q, "m_61_70", 46).wert, 76);
  assert.equal(schlageNach(q, "w_31_40", 46).wert, 75);
  assert.equal(schlageNach(q, "w_ue70", 35).wert, 75);
  assert.equal(schlageNach(q, "m_ue70", 31).wert, 75);
  const summe = (gs) => q.gruppen.filter((g) => g.geschlecht === gs && g.alter).reduce((a, g) => a + g.n, 0);
  assert.equal(summe("w"), 1237);
  assert.equal(summe("m"), 1233);
});
pruefe("LPFS-BF gemeinsame Metrik: 40 -> T 69,98 mit Intervall aus SE 0,28 (Tab. S4)", () => {
  const e = ergebnis(lpfs, "gemeinsame_metrik", "summe", 40, { art: "gesamt" }).ergebnis;
  assert.equal(e.wert, 69.98);
  const q = lpfs.quellen.find((x) => x.id === "gemeinsame_metrik");
  const breite = 1.96 * q.intervall.faktor * 0.28;
  assert.ok(Math.abs(e.intervall.unten - (69.98 - breite)) < 1e-9);
  assert.ok(Math.abs(e.intervall.oben - (69.98 + breite)) < 1e-9);
});

// --- IPO-16 (Zimmermann et al., 2015, Anhang) -------------------------------

const ipo = lade("ipo16.json");
pruefe("IPO-16: Frauen 31–40, Mittelwert 3,00 -> T 65 (Anhang, Tabelle 1)", () => {
  const e = ergebnis(ipo, "zimmermann2015", "mittelwert", 3.0, { art: "geschlecht_alter", geschlecht: "w", alter: 35 });
  assert.equal(e.gruppe.id, "w_31_40");
  assert.equal(e.ergebnis.wert, 65);
});
pruefe("IPO-16: Summenwert 37 = Mittelwert 2,31; Männer 41–65 -> T 59 (Tabelle 2)", () => {
  const e = ergebnis(ipo, "zimmermann2015", "summe", 37, { art: "geschlecht_alter", geschlecht: "m", alter: 50 });
  assert.equal(e.roh, 2.31);
  assert.equal(e.ergebnis.wert, 59);
});
pruefe("IPO-16: Altersgrenzen der Gruppen (20 -> unter 21, 76 -> über 75)", () => {
  const q = ipo.quellen[0];
  assert.equal(bestimmeGruppe(q, { art: "geschlecht_alter", geschlecht: "w", alter: 20 }).gruppe.id, "w_u21");
  assert.equal(bestimmeGruppe(q, { art: "geschlecht_alter", geschlecht: "w", alter: 21 }).gruppe.id, "w_21_30");
  assert.equal(bestimmeGruppe(q, { art: "geschlecht_alter", geschlecht: "m", alter: 76 }).gruppe.id, "m_ue75");
  assert.ok(bestimmeGruppe(q, { art: "gesamt" }).fehler, "keine Gesamtnorm");
});
pruefe("IPO-16: lückenhafte Männerzeilen (Männer unter 21: 3,38 -> T 72, 3,44 -> darüber)", () => {
  const q = ipo.quellen[0];
  assert.equal(schlageNach(q, "m_u21", 3.38).wert, 72);
  assert.deepEqual(schlageNach(q, "m_u21", 3.44), { status: "ueber", grenze: { roh: 3.38, wert: 72 } });
  assert.equal(schlageNach(q, "m_41_65", 3.5).wert, 79);
});
pruefe("IPO-16: Mittelwert über 3,50 liegt oberhalb der Tabelle", () => {
  const e = ergebnis(ipo, "zimmermann2015", "mittelwert", 4.2, { art: "geschlecht_alter", geschlecht: "w", alter: 50 });
  assert.equal(e.ergebnis.status, "ueber");
});

// --- IPO-16: Normen mit normpipe (normierung/ipo16/ergebnis) ---------------

pruefe("IPO-16 normpipe: Gesamtstichprobe, Mittelwert 2,00 -> T 53,0, Prozentrang 61,8, Intervall 47,0 bis 57,9", () => {
  const e = ergebnis(ipo, "normpipe", "mittelwert", 2.0, { art: "gesamt" });
  assert.equal(e.gruppe.id, "gesamt");
  assert.equal(e.ergebnis.wert, 53);
  assert.equal(e.ergebnis.prozentrang, 61.8);
  assert.deepEqual(e.ergebnis.intervall, { unten: 47, oben: 57.9, niveau: 95, typ: "integriert" });
});
pruefe("IPO-16 normpipe: Altersgruppen wie publiziert (20 -> 14–20, 21 -> 21–30, 76 -> ab 76), Summe 58 extrapoliert", () => {
  const q = ipo.quellen.find((x) => x.id === "normpipe");
  assert.equal(bestimmeGruppe(q, { art: "geschlecht_alter", geschlecht: "w", alter: 20 }).gruppe.id, "w_14_20");
  assert.equal(bestimmeGruppe(q, { art: "geschlecht_alter", geschlecht: "w", alter: 21 }).gruppe.id, "w_21_30");
  assert.equal(bestimmeGruppe(q, { art: "geschlecht_alter", geschlecht: "m", alter: 76 }).gruppe.id, "m_76_x");
  const e = ergebnis(ipo, "normpipe", "summe", 58, { art: "geschlecht_alter", geschlecht: "w", alter: 35 });
  assert.equal(e.raster.roh, 3.625);
  assert.equal(e.ergebnis.wert, 77.4);
  assert.equal(e.ergebnis.extrapoliert, true);
});
pruefe("IPO-16 normpipe: Rechner stimmt mit norm_tables.csv und run_info.json des Laufs überein", () => {
  const lauf = join(wurzel, "normierung", "ipo16", "ergebnis");
  const q = ipo.quellen.find((x) => x.id === "normpipe");
  const info = JSON.parse(readFileSync(join(lauf, "run_info.json"), "utf8"));
  assert.ok(q.erzeugt_mit.includes(info.instrument.configuration_hash.slice(0, 12)), "Konfiguration des Laufs");
  assert.equal(q.n, info.reference_n);
  assert.equal(info.measurement_engine, "mirt");
  const zeilen = readFileSync(join(lauf, "norm_tables.csv"), "utf8").trim().split("\n").map((z) => z.match(/("[^"]*"|[^,]*)(,|$)/g).map((f) => f.replace(/,$/, "").replace(/^"|"$/g, "")));
  const kopf = zeilen.shift();
  const spalte = (name) => kopf.indexOf(name);
  const rund = (x) => Math.floor(Number(x) * 10 + 0.5 + 1e-9) / 10;
  const zelle = (geschlecht, alter) => {
    if (!geschlecht) return "gesamt";
    const [von, bis] = alter.replace(/[[\]()]/g, "").split(",");
    return `${geschlecht === "f" ? "w" : "m"}_${von}_${bis === "Inf" ? "x" : Number(bis) - 1}`;
  };
  let anzahl = 0;
  for (const z of zeilen) {
    if (z.length < kopf.length) continue;
    const id = zelle(z[spalte("gender")], z[spalte("age_group")]);
    const i = q.zeilen.findIndex((r) => Math.abs(r[0] - Number(z[spalte("raw")])) < 1e-6);
    const j = q.spalten.indexOf(id);
    assert.ok(i >= 0 && j >= 0, `${id}, ${z[spalte("raw")]}`);
    assert.equal(q.zeilen[i][j + 1], rund(z[spalte("T")]), `T ${id} ${z[spalte("raw")]}`);
    assert.deepEqual(q.intervall.werte[i][j], [rund(z[spalte("T_int_lo")]), rund(z[spalte("T_int_hi")])], `Intervall ${id} ${z[spalte("raw")]}`);
    anzahl++;
  }
  assert.equal(anzahl, q.zeilen.length * q.spalten.length);
});

// --- RFQ-6 (Spitzer et al., 2021, Tab. 4) -----------------------------------

const rfq = lade("rfq.json");
pruefe("RFQ-6: Gesamt 2,17 -> Prozentrang 50 (Tab. 4)", () => {
  assert.deepEqual(ergebnis(rfq, "spitzer2021", "mittelwert", 2.17, { art: "gesamt" }).ergebnis, { status: "genau", von: 50, bis: 50 });
});
pruefe("RFQ-6: Summe 13 (= 2,17) wie Mittelwert 2,17", () => {
  const e = ergebnis(rfq, "spitzer2021", "summe", 13, { art: "gesamt" });
  assert.equal(e.roh, 2.17);
  assert.equal(e.ergebnis.von, 50);
});
pruefe("RFQ-6: 1,00 -> Prozentrang 5 bis 15 (Bindung)", () => {
  assert.deepEqual(ergebnis(rfq, "spitzer2021", "mittelwert", 1, { art: "gesamt" }).ergebnis, { status: "genau", von: 5, bis: 15 });
});
pruefe("RFQ-6: Männer 2,50 -> zwischen PR 60 und 65; 5,00 -> über PR 95", () => {
  const m = { art: "geschlecht", geschlecht: "m" };
  assert.deepEqual(ergebnis(rfq, "spitzer2021", "mittelwert", 2.5, m).ergebnis, { status: "zwischen", von: 60, bis: 65 });
  assert.deepEqual(ergebnis(rfq, "spitzer2021", "mittelwert", 5, m).ergebnis, { status: "ueber", grenze: 95 });
});

// --- Gemeinsame Metrik (Zimmermann et al., 2020, Tabelle S4) ----------------

const sefp = lade("sefp-s.json");
const saspd = lade("saspd.json");
const gesamt = { art: "gesamt" };
pruefe("Gemeinsame Metrik: Zeilenzahl je Instrument wie in Tabelle S4", () => {
  const zeilen = (d) => d.quellen.find((q) => q.id === "gemeinsame_metrik").zeilen.length;
  assert.deepEqual([zeilen(ipo), zeilen(lpfs), zeilen(sefp), zeilen(saspd)], [65, 37, 241, 28]);
});
pruefe("Gemeinsame Metrik: Ankerwerte aus dem Artikeltext liegen bei T 50 und T 70 (IPO 1,69/3,56; LPFS-BF 17/40; SEFP-S 1,66/2,90; SASPD 4/15)", () => {
  const nah = (def, modus, wert, t) => {
    const w = ergebnis(def, "gemeinsame_metrik", modus, wert, gesamt).ergebnis.wert;
    assert.ok(Math.abs(w - t) < 1.5, `${def.instrument} ${wert}: ${w}`);
  };
  nah(ipo, "mittelwert", 1.69, 50); nah(ipo, "mittelwert", 3.56, 70);
  nah(lpfs, "summe", 17, 50); nah(lpfs, "summe", 40, 70);
  nah(sefp, "mittelwert", 1.66, 50); nah(sefp, "mittelwert", 2.9, 70);
  nah(saspd, "summe", 4, 50); nah(saspd, "summe", 15, 70);
});
pruefe("Gemeinsame Metrik: IPO-16 3,56 -> T 69,67; SASPD 15 -> T 69,60 (Tab. S4)", () => {
  assert.equal(ergebnis(ipo, "gemeinsame_metrik", "mittelwert", 3.56, gesamt).ergebnis.wert, 69.67);
  assert.equal(ergebnis(saspd, "gemeinsame_metrik", "summe", 15, gesamt).ergebnis.wert, 69.6);
});
pruefe("Gemeinsame Metrik: Rasterabgleich (IPO-16 Summe 58 = 3,625, in S4 als 3,62; SEFP-S 1,03 = Summe 82 -> Zeile 1,02)", () => {
  const a = ergebnis(ipo, "gemeinsame_metrik", "summe", 58, gesamt);
  assert.equal(a.raster.roh, 3.62);
  assert.equal(a.ergebnis.wert, 70.3);
  const b = ergebnis(ipo, "gemeinsame_metrik", "mittelwert", 3.63, gesamt);
  assert.equal(b.ergebnis.wert, 70.3);
  const c = ergebnis(sefp, "gemeinsame_metrik", "mittelwert", 1.03, gesamt);
  assert.equal(c.raster.summe, 82);
  assert.equal(c.ergebnis.wert, 23.07);
  // Die publizierte IPO-Normtabelle rundet dagegen kaufmännisch (2,375 -> 2,38)
  assert.equal(ergebnis(ipo, "zimmermann2015", "summe", 38, { art: "geschlecht_alter", geschlecht: "w", alter: 50 }).roh, 2.38);
});

// --- PDS-ICD-11 (Zimmermann et al., 2023, Tabelle S6) -----------------------

const pds = lade("pds-icd11.json");
pruefe("PDS-ICD-11 deskriptiv: gesamt 10 -> T 61; 61–74 Jahre, 13 -> T 70 (Tdes)", () => {
  assert.equal(ergebnis(pds, "zimmermann2023_deskriptiv", "summe", 10, gesamt).ergebnis.wert, 61);
  const e = ergebnis(pds, "zimmermann2023_deskriptiv", "summe", 13, { art: "alter", alter: 70 });
  assert.equal(e.gruppe.id, "a_61_74");
  assert.equal(e.ergebnis.wert, 70);
});
pruefe("PDS-ICD-11 deskriptiv: 31–40 Jahre enden bei 19 (T 76); ohne Alter oder über 74 keine Gruppe", () => {
  assert.deepEqual(ergebnis(pds, "zimmermann2023_deskriptiv", "summe", 20, { art: "alter", alter: 35 }).ergebnis,
    { status: "ueber", grenze: { roh: 19, wert: 76 } });
  assert.equal(ergebnis(pds, "zimmermann2023_deskriptiv", "summe", 20, { art: "alter" }).fehler.gruppe, "alter");
  assert.match(ergebnis(pds, "zimmermann2023_deskriptiv", "summe", 20, { art: "alter", alter: 80 }).fehler.gruppe, /18 bis 74/);
  assert.equal(ergebnis(pds, "zimmermann2023_deskriptiv", "summe", 20, { art: "alter", alter: 40, geschlecht: "" }).gruppe.id, "a_31_40");
});
pruefe("PDS-ICD-11 modellbasiert: 0 -> T 36 [24, 49], 18 -> T 70 [63, 76], 32 -> T 90 [81, 100] (TGRM)", () => {
  const t = (w) => ergebnis(pds, "zimmermann2023_grm", "summe", w, gesamt).ergebnis;
  assert.deepEqual(t(0), { status: "genau", roh: 0, wert: 36, intervall: { unten: 24, oben: 49, niveau: 95, typ: "individuell" } });
  assert.deepEqual(t(18).intervall, { unten: 63, oben: 76, niveau: 95, typ: "individuell" });
  assert.equal(t(32).wert, 90);
  assert.match(ergebnis(pds, "zimmermann2023_grm", "summe", 33, gesamt).fehler.wert, /zwischen 0 und 32/);
});

console.log(`\n${n} Prüfungen bestanden.`);
