// normen-kern.js
// Normwerte aus Normtabellen nachschlagen: Rohwert bilden (aus dem Gesamtwert
// oder aus Itemantworten), Bezugsgruppe bestimmen, Tabellenwert und Intervall
// suchen. Reine Funktionen ohne Seitenbezug; laufen im Browser und in Node.
//
// Datenquelle: daten/normen/<instrument>.json. Jede Datei beschreibt den
// Rohwert des Instruments, auf Wunsch die Itemeingabe, und eine oder mehrere
// Normgrundlagen ("quellen"): etwa die im Validierungsartikel publizierte
// Tabelle, modellbasierte Normen, die gemeinsame Metrik oder mit normpipe
// berechnete Normen. Publizierte Tabellen sind unverändert aus den Artikeln
// übernommen; der Rechner interpoliert nicht, sondern nennt bei Lücken die
// benachbarten Zeilen. Jede Normgrundlage legt fest, wie ihr Punktwert
// entsteht (punktwertArt) und welches Intervall sie nennt (höchstens eines).

import { t, feld } from "./sprache.js";

export const KERN_VERSION = "1.1.0";

const EPS = 1e-9;
const istZahl = (x) => typeof x === "number" && Number.isFinite(x);

// Kaufmännisch auf `stellen` Nachkommastellen runden. Die Tabellen führen
// Mittelwerte gerundet (z. B. 37/16 = 2,3125 -> 2,31; 38/16 = 2,375 -> 2,38).
export function runde(x, stellen) {
  const f = 10 ** stellen;
  return Math.round(x * f + EPS) / f;
}

// "2,31" oder "2.31" -> 2.31; leere Eingabe -> null; sonst NaN
export function leseZahl(text) {
  const t = String(text ?? "").trim().replace(",", ".");
  if (t === "") return null;
  return /^[+-]?(\d+\.?\d*|\.\d+)$/.test(t) ? Number(t) : NaN;
}

// ---------------------------------------------------------------------------
// Rohwert
// ---------------------------------------------------------------------------

// Kleinster und größter Summenwert. Bei Items mit unterschiedlichem
// Wertebereich (PDS-ICD-11) steht der Bereich ausdrücklich in der Datei.
export function summenbereich(r) {
  return {
    summeMin: r.summe_min ?? r.items * r.item_min,
    summeMax: r.summe_max ?? r.items * r.item_max,
  };
}

// eingabe = { modus: "summe" | "mittelwert", wert: Zahl }
// Rückgabe: { roh } oder { fehler }. Bei Mittelwerten ist `roh` auf die
// Nachkommastellen der Tabelle gerundet, `exakt` der ungerundete Wert.
export function bildeRohwert(def, eingabe) {
  const r = def.rohwert;
  const { modus, wert } = eingabe;
  if (wert === null || wert === undefined) return { fehler: "leer" };
  if (!istZahl(wert)) return { fehler: t("Bitte eine Zahl eingeben.") };
  const { summeMin, summeMax } = summenbereich(r);

  if (modus === "summe") {
    if (!Number.isInteger(wert)) return { fehler: t("Der Summenwert ist eine ganze Zahl.") };
    if (wert < summeMin || wert > summeMax) {
      return { fehler: t("Der Summenwert liegt zwischen {min} und {max}.", { min: summeMin, max: summeMax }) };
    }
    if (r.art === "summe") return { roh: wert, exakt: wert };
    const exakt = wert / r.items;
    return { roh: runde(exakt, r.dezimalen), exakt };
  }
  if (modus === "mittelwert" && r.art === "mittelwert") {
    if (wert < r.item_min - EPS || wert > r.item_max + EPS) {
      return { fehler: t("Der Mittelwert liegt zwischen {min} und {max}.", { min: r.item_min, max: r.item_max }) };
    }
    return { roh: runde(wert, r.dezimalen), exakt: wert };
  }
  return { fehler: t("Diese Eingabeart passt nicht zum Instrument.") };
}

// ---------------------------------------------------------------------------
// Itemeingabe
// ---------------------------------------------------------------------------

// Der Auswertungsschlüssel steht in rohwert.itemeingabe:
//   bloecke   [{ items: [Nummern im Bogen], werte: [min, max], punkte?: [...] }]
//             `werte` ist der Bereich der Eingabe. `punkte` ordnet jeder
//             Eingabe (min, min + 1, …) ihre Punktzahl zu, etwa 2-1-0-1-2 bei
//             den bipolaren Items der PDS-ICD-11; ohne `punkte` zählt die
//             Eingabe selbst.
//   umgepolt  Nummern der Items, deren Eingabe umgepolt wird (min + max − x)
//   subskalen [{ id, name, items, art: "summe" | "mittelwert", dezimalen? }]
export function itemPlan(def) {
  const ie = def.rohwert.itemeingabe;
  if (!ie) return null;
  const umgepolt = new Set(ie.umgepolt ?? []);
  const items = [];
  ie.bloecke.forEach((b, block) => {
    for (const nr of b.items) {
      items.push({ nr, block, min: b.werte[0], max: b.werte[1], punkte: b.punkte ?? null, umgepolt: umgepolt.has(nr) });
    }
  });
  return { items, bloecke: ie.bloecke, subskalen: ie.subskalen ?? [] };
}

// Punktzahl einer gültigen Eingabe nach dem Auswertungsschlüssel
export function punktzahl(item, x) {
  if (item.punkte) return item.punkte[x - item.min];
  return item.umgepolt ? item.min + item.max - x : x;
}

const liste = (nummern) => nummern.join(", ");

// antworten = { Itemnummer: "Eingabe" }. Rückgabe:
//   { punkte, fehlend, ungueltig, beantwortet, n, summe, subskalen, fehler? }
// `summe` und die Subskalen gibt es nur, wenn alle beteiligten Items gültig
// beantwortet sind: Die Normtabellen beruhen auf vollständigen Bögen.
export function werteItemsAus(def, antworten) {
  const plan = itemPlan(def);
  if (!plan) return { fehler: t("Für dieses Instrument ist keine Itemeingabe hinterlegt.") };
  const punkte = {};
  const fehlend = [];
  const ungueltig = [];
  for (const it of plan.items) {
    const t = String(antworten?.[it.nr] ?? "").trim();
    if (t === "") { fehlend.push(it.nr); continue; }
    const x = leseZahl(t);
    if (!Number.isInteger(x) || x < it.min || x > it.max) { ungueltig.push(it.nr); continue; }
    punkte[it.nr] = punktzahl(it, x);
  }
  const n = plan.items.length;
  const beantwortet = n - fehlend.length - ungueltig.length;
  const summeAus = (nummern) => nummern.reduce((s, nr) => s + punkte[nr], 0);
  const vollstaendig = (nummern) => nummern.every((nr) => punkte[nr] !== undefined);

  const subskalen = plan.subskalen.map((s) => {
    const items = plan.items.filter((it) => s.items.includes(it.nr));
    const pMin = (it) => (it.punkte ? Math.min(...it.punkte) : it.min);
    const pMax = (it) => (it.punkte ? Math.max(...it.punkte) : it.max);
    const min = items.reduce((a, it) => a + pMin(it), 0);
    const max = items.reduce((a, it) => a + pMax(it), 0);
    const dez = s.art === "mittelwert" ? (s.dezimalen ?? 2) : 0;
    const teiler = s.art === "mittelwert" ? s.items.length : 1;
    const roh = vollstaendig(s.items) ? runde(summeAus(s.items) / teiler, dez) : null;
    return { id: s.id, name: feld(s, "name"), art: s.art, items: s.items, dezimalen: dez, roh, min: min / teiler, max: max / teiler };
  });

  const ergebnis = { punkte, fehlend, ungueltig, beantwortet, n, summe: null, subskalen };
  if (ungueltig.length) {
    const bereiche = [...new Set(plan.items.filter((it) => ungueltig.includes(it.nr)).map((it) => t("{von} bis {bis}", { von: it.min, bis: it.max })))];
    ergebnis.fehler = t("Ungültige Eingabe bei Item {items} (erlaubt: {bereiche}).", { items: liste(ungueltig), bereiche: bereiche.join(t(" bzw. ")) });
  } else if (fehlend.length === n) {
    ergebnis.fehler = "leer";
  } else if (fehlend.length) {
    ergebnis.fehler = t("Es fehlen Antworten bei Item {items}. Die Normen beruhen auf vollständig beantworteten Bögen; bitte alle Items eintragen.", { items: liste(fehlend) });
  } else {
    ergebnis.summe = summeAus(plan.items.map((it) => it.nr));
  }
  return ergebnis;
}

// ---------------------------------------------------------------------------
// Bezugsgruppe
// ---------------------------------------------------------------------------

const imAlter = (g, alter) => {
  const [von, bis] = g.alter;
  return (von === null || alter >= von) && (bis === null || alter <= bis);
};

// wahl = { art: "gesamt" | "geschlecht" | "alter" | "geschlecht_alter", geschlecht: "w" | "m", alter: Zahl }
// Rückgabe: { gruppe } oder { fehler }
export function bestimmeGruppe(quelle, wahl) {
  const { art, geschlecht, alter } = wahl;
  if (!quelle.bezugsgruppen.includes(art)) return { fehler: t("Für diese Normgrundlage gibt es diese Bezugsgruppe nicht.") };
  const gruppen = quelle.gruppen;
  if (art === "gesamt") {
    const g = gruppen.find((x) => x.id === "gesamt");
    return g ? { gruppe: g } : { fehler: t("Keine Gesamtnorm vorhanden.") };
  }
  const mitGeschlecht = art !== "alter";
  if (mitGeschlecht && geschlecht !== "w" && geschlecht !== "m") return { fehler: "geschlecht" };
  if (art === "geschlecht") {
    const g = gruppen.find((x) => x.geschlecht === geschlecht && !x.alter);
    return g ? { gruppe: g } : { fehler: t("Keine Norm für dieses Geschlecht vorhanden.") };
  }
  if (alter === null || alter === undefined) return { fehler: "alter" };
  if (!istZahl(alter) || !Number.isInteger(alter)) return { fehler: t("Bitte das Alter in ganzen Jahren eingeben.") };
  const kandidaten = gruppen.filter((x) => x.alter && (mitGeschlecht ? x.geschlecht === geschlecht : !x.geschlecht));
  const g = kandidaten.find((x) => imAlter(x, alter));
  if (g) return { gruppe: g };
  const unten = Math.min(...kandidaten.map((x) => x.alter[0] ?? -Infinity));
  const oben = Math.max(...kandidaten.map((x) => x.alter[1] ?? Infinity));
  const spanne = t("{von} bis {bis}", { von: Number.isFinite(unten) ? unten : "…", bis: Number.isFinite(oben) ? oben : "…" });
  return { fehler: t("Für {alter} Jahre gibt es keine Normgruppe (Tabelle: {spanne} Jahre).", { alter, spanne }) };
}

// ---------------------------------------------------------------------------
// Intervalle
// ---------------------------------------------------------------------------

// Intervall einer Quelle, höchstens eines, mit `typ`:
//   individuell  Konfidenzintervall um den geschätzten wahren Wert: Messfehler
//                der Person bei feststehenden Normwerten
//   integriert   zusätzlich die Unsicherheit der Normwerte selbst
// Ein Intervall nur für die Unsicherheit des Normwerts (in normpipe-Tabellen
// das Normband) ist keine Angabe über die Person und wird nicht übernommen.
// `je_spalte: true` heißt: `werte[zeile]` enthält einen Eintrag je Spalte
// (Bezugsgruppe); sonst gilt der Wert für die einzige Spalte der Tabelle.
export const INTERVALLTYPEN = ["individuell", "integriert"];

export function intervallArt(quelle) {
  return quelle.intervall ? { typ: "individuell", ...quelle.intervall } : null;
}

// Intervall zu einer Tabellenzeile, falls die Quelle eines nennt:
//   art "grenzen":        Unter- und Obergrenze stehen in der Tabelle
//   art "standardfehler": Tabellenwert ± z × faktor × Standardfehler
//                         (faktor rechnet den Standardfehler in T-Punkte um)
// optionen = { spalte: Index der Gruppe ab 0 }
export function intervall(quelle, zeile, wert, optionen = {}) {
  const iv = intervallArt(quelle);
  if (!iv) return null;
  let w = iv.werte[zeile];
  if (iv.je_spalte) w = w?.[optionen.spalte ?? 0];
  if (w === null || w === undefined) return null;
  if (iv.art === "grenzen") {
    if (!istZahl(w[0]) || !istZahl(w[1])) return null;
    return { unten: w[0], oben: w[1], niveau: iv.niveau, typ: iv.typ };
  }
  if (iv.art === "standardfehler") {
    const se = w * (iv.faktor ?? 1);
    return { unten: wert - iv.z * se, oben: wert + iv.z * se, niveau: iv.niveau, se, typ: iv.typ };
  }
  throw new Error(`Unbekannte Intervallart ${iv.art}`);
}

// ---------------------------------------------------------------------------
// Punktwert und Prozentrang
// ---------------------------------------------------------------------------

// Wie der Punktwert einer Normgrundlage entsteht:
//   kumulativ    T-Wert aus dem Prozentrang P(X ≤ x), über die Normalverteilung
//   mitte        T-Wert aus dem Prozentrang P(X < x) + ½·P(X = x)
//   linear       T = 50 + 10 · (x − M) / SD der Normstichprobe
//   modell       Schätzung des wahren Werts in einem Messmodell (IRT)
//   prozentrang  die Tabelle nennt Prozentränge statt T-Werten
export function punktwertArt(quelle) {
  if (quelle.kennwert === "PR") return "prozentrang";
  if (quelle.grundlage === "modell" || quelle.grundlage === "gemeinsame_metrik") return "modell";
  if (quelle.transformation === "linear") return "linear";
  return quelle.prozentrang === "mitte" ? "mitte" : "kumulativ";
}

// Verteilungsfunktion der Standardnormalverteilung (Abramowitz & Stegun 26.2.17,
// Fehler unter 7,5 · 10⁻⁸)
export function phi(z) {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989422804014327 * Math.exp(-z * z / 2);
  const p = d * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return z >= 0 ? 1 - p : p;
}

// Prozentrang (0 bis 100) eines T-Werts auf einer normalverteilten Skala
export const prozentrangAusT = (t) => 100 * phi((t - 50) / 10);

// Prozentrang zu einem Ergebnis von schlageNach. `herkunft` ist "tabelle", wenn
// die Normtabelle den Prozentrang nennt (normpipe), sonst "umgerechnet": aus
// dem T-Wert über die Normalverteilung, was bei T-Werten aus einer
// Flächentransformation und bei Modellschätzungen auf der T-Skala gilt.
// Lineare T-Werte und Prozentrangtabellen liefern null.
//   { status: "genau", wert } | { status: "zwischen", von, bis } | { status: "ueber" | "unter", grenze }
export function prozentrangZu(quelle, e) {
  const art = punktwertArt(quelle);
  if (art === "linear" || art === "prozentrang") return null;
  if (e.status === "genau") {
    return istZahl(e.prozentrang)
      ? { status: "genau", wert: e.prozentrang, herkunft: "tabelle" }
      : { status: "genau", wert: prozentrangAusT(e.wert), herkunft: "umgerechnet" };
  }
  if (e.status === "zwischen") {
    return { status: "zwischen", von: prozentrangAusT(e.unten.wert), bis: prozentrangAusT(e.oben.wert), herkunft: "umgerechnet" };
  }
  if (e.status === "ueber" || e.status === "unter") {
    return { status: e.status, grenze: prozentrangAusT(e.grenze.wert), herkunft: "umgerechnet" };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Nachschlagen
// ---------------------------------------------------------------------------

// Rohwert -> Kennwert (T). Rückgabe mit `status`:
//   genau    { wert, roh }
//   zwischen { unten: {roh, wert}, oben: {roh, wert} }   Rohwert fehlt in der Tabelle
//   unter    { grenze: {roh, wert} }                       unterhalb der ersten Zeile
//   ueber    { grenze: {roh, wert} }                       oberhalb der letzten Zeile
function rohZuKennwert(zeilen, spalte, roh) {
  const z = zeilen.filter((r) => istZahl(r[spalte])).map((r) => ({ roh: r[0], wert: r[spalte] }));
  if (z.length === 0) return { status: "leer" };
  const treffer = z.find((r) => Math.abs(r.roh - roh) < EPS);
  if (treffer) return { status: "genau", ...treffer };
  if (roh < z[0].roh) return { status: "unter", grenze: z[0] };
  if (roh > z[z.length - 1].roh) return { status: "ueber", grenze: z[z.length - 1] };
  const i = z.findIndex((r) => r.roh > roh);
  return { status: "zwischen", unten: z[i - 1], oben: z[i] };
}

// Kennwert -> Rohwert (Prozentrangtabelle wie beim RFQ-6). Die Tabelle nennt zu
// jedem Prozentrang den Skalenwert; gesucht ist der Prozentrangbereich eines Werts.
//   genau    { von, bis }   der Wert steht in der Tabelle (bei Bindungen ein Bereich)
//   zwischen { von, bis }   der Wert liegt zwischen zwei Tabellenzeilen
//   unter    { grenze }     unterhalb des kleinsten tabellierten Prozentrangs
//   ueber    { grenze }     oberhalb des größten tabellierten Prozentrangs
function kennwertZuRoh(zeilen, spalte, roh) {
  const z = zeilen.filter((r) => istZahl(r[spalte])).map((r) => ({ kennwert: r[0], roh: r[spalte] }));
  if (z.length === 0) return { status: "leer" };
  const gleich = z.filter((r) => Math.abs(r.roh - roh) < EPS);
  if (gleich.length) return { status: "genau", von: gleich[0].kennwert, bis: gleich[gleich.length - 1].kennwert };
  const unten = z.filter((r) => r.roh < roh).pop();
  const oben = z.find((r) => r.roh > roh);
  if (!unten) return { status: "unter", grenze: oben.kennwert };
  if (!oben) return { status: "ueber", grenze: unten.kennwert };
  return { status: "zwischen", von: unten.kennwert, bis: oben.kennwert };
}

export function schlageNach(quelle, gruppenId, roh) {
  const spalte = quelle.spalten.indexOf(gruppenId) + 1;
  if (spalte === 0) throw new Error(`Unbekannte Gruppe ${gruppenId}`);
  if (quelle.richtung === "kennwert_zu_rohwert") return kennwertZuRoh(quelle.zeilen, spalte, roh);
  const e = rohZuKennwert(quelle.zeilen, spalte, roh);
  if (e.status === "genau") {
    const zeile = quelle.zeilen.findIndex((r) => Math.abs(r[0] - e.roh) < EPS);
    const iv = intervall(quelle, zeile, e.wert, { spalte: spalte - 1 });
    if (iv) e.intervall = iv;
    // Zusätze aus normpipe: Prozentrang (0 bis 100) und Extrapolationsmarke je Gruppe
    const pr = quelle.prozentraenge?.[zeile]?.[spalte - 1];
    if (istZahl(pr)) e.prozentrang = pr;
    if (quelle.extrapoliert?.[zeile]?.[spalte - 1]) e.extrapoliert = true;
  }
  return e;
}

// Rasterabgleich für Umrechnungstabellen, die jeden möglichen Rohwert
// enthalten (Tabelle S4 der gemeinsamen Metrik). Die Tabelle rundet Mittelwerte
// anders als die übrigen Normtabellen (3,625 steht dort als 3,62). Deshalb wird
// der ungerundete Wert auf den nächsten möglichen Rohwert (Summe ÷ Itemzahl)
// gesetzt und die nächstgelegene Tabellenzeile gesucht.
export function rasterRohwert(def, quelle, exakt) {
  const r = def.rohwert;
  const schritt = r.art === "mittelwert" ? 1 / r.items : 1;
  const summe = Math.round(exakt / schritt + EPS);
  const moeglich = summe * schritt;
  let best = null;
  for (const z of quelle.zeilen) {
    const abstand = Math.abs(z[0] - moeglich);
    if (!best || abstand < best.abstand) best = { roh: z[0], abstand };
  }
  const toleranz = r.art === "mittelwert" ? 0.5 * 10 ** -r.dezimalen + EPS : EPS;
  return best && best.abstand <= toleranz
    ? { roh: best.roh, moeglich, summe: r.art === "mittelwert" ? summe : moeglich }
    : null;
}

// T-Wert-Bereiche wie im PID-5-Rechner: ab 60 leicht, ab 65 mäßig, ab 70 stark erhöht
export function bereich(t) {
  if (!istZahl(t)) return null;
  if (t >= 70) return "stark";
  if (t >= 65) return "maessig";
  if (t >= 60) return "leicht";
  return null;
}

// ---------------------------------------------------------------------------
// Gesamtablauf
// ---------------------------------------------------------------------------

// eingabe = { quelle: id, modus: "summe" | "mittelwert" | "items", wert, antworten,
//             wahl: { art, geschlecht, alter } }
export function auswerten(def, eingabe) {
  const quelle = def.quellen.find((q) => q.id === eingabe.quelle);
  if (!quelle) return { fehler: { quelle: t("Unbekannte Normgrundlage.") } };
  if (quelle.verfuegbar === false) return { fehler: { quelle: feld(quelle, "grund") } };
  const fehler = {};
  let items = null;
  let roh;
  if (eingabe.modus === "items") {
    items = werteItemsAus(def, eingabe.antworten);
    if (items.fehler) {
      fehler.items = items.fehler;
      roh = { fehler: "items" };
    } else {
      roh = bildeRohwert(def, { modus: "summe", wert: items.summe });
    }
  } else {
    roh = bildeRohwert(def, eingabe);
  }
  if (roh.fehler && roh.fehler !== "items") fehler.wert = roh.fehler;
  const g = bestimmeGruppe(quelle, eingabe.wahl);
  if (g.fehler) fehler.gruppe = g.fehler;
  if (Object.keys(fehler).length) return { fehler, quelle, items };
  if (quelle.abgleich === "raster") {
    const ras = rasterRohwert(def, quelle, roh.exakt);
    if (ras) {
      const ergebnis = schlageNach(quelle, g.gruppe.id, ras.roh);
      return { quelle, gruppe: g.gruppe, roh: roh.roh, exakt: roh.exakt, raster: ras, ergebnis, items };
    }
  }
  const ergebnis = schlageNach(quelle, g.gruppe.id, roh.roh);
  return { quelle, gruppe: g.gruppe, roh: roh.roh, exakt: roh.exakt, ergebnis, items };
}
