// normen-kern.js
// Normwerte aus publizierten Normtabellen nachschlagen: Rohwert bilden,
// Bezugsgruppe bestimmen, Tabellenwert suchen. Reine Funktionen ohne
// Seitenbezug; laufen im Browser und in Node.
//
// Datenquelle: daten/normen/<instrument>.json. Jede Datei beschreibt den
// Rohwert des Instruments und eine oder mehrere Normgrundlagen ("quellen"),
// etwa die im Validierungsartikel publizierte Tabelle oder die gemeinsame
// Metrik. Die Tabellen sind unverändert aus den Artikeln übernommen; der
// Rechner interpoliert nicht, sondern nennt bei Lücken die benachbarten Zeilen.
// Nennt eine Quelle ein Intervall (Konfidenzintervall oder Standardfehler),
// gibt der Rechner es zum Tabellenwert mit aus.

export const KERN_VERSION = "0.2.0 (Prototyp)";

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
  if (!istZahl(wert)) return { fehler: "Bitte eine Zahl eingeben." };
  const { summeMin, summeMax } = summenbereich(r);

  if (modus === "summe") {
    if (!Number.isInteger(wert)) return { fehler: "Der Summenwert ist eine ganze Zahl." };
    if (wert < summeMin || wert > summeMax) {
      return { fehler: `Der Summenwert liegt zwischen ${summeMin} und ${summeMax}.` };
    }
    if (r.art === "summe") return { roh: wert, exakt: wert };
    const exakt = wert / r.items;
    return { roh: runde(exakt, r.dezimalen), exakt };
  }
  if (modus === "mittelwert" && r.art === "mittelwert") {
    if (wert < r.item_min - EPS || wert > r.item_max + EPS) {
      return { fehler: `Der Mittelwert liegt zwischen ${r.item_min} und ${r.item_max}.` };
    }
    return { roh: runde(wert, r.dezimalen), exakt: wert };
  }
  return { fehler: "Diese Eingabeart passt nicht zum Instrument." };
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
  if (!quelle.bezugsgruppen.includes(art)) return { fehler: "Für diese Normgrundlage gibt es diese Bezugsgruppe nicht." };
  const gruppen = quelle.gruppen;
  if (art === "gesamt") {
    const g = gruppen.find((x) => x.id === "gesamt");
    return g ? { gruppe: g } : { fehler: "Keine Gesamtnorm vorhanden." };
  }
  const mitGeschlecht = art !== "alter";
  if (mitGeschlecht && geschlecht !== "w" && geschlecht !== "m") return { fehler: "geschlecht" };
  if (art === "geschlecht") {
    const g = gruppen.find((x) => x.geschlecht === geschlecht && !x.alter);
    return g ? { gruppe: g } : { fehler: "Keine Norm für dieses Geschlecht vorhanden." };
  }
  if (alter === null || alter === undefined) return { fehler: "alter" };
  if (!istZahl(alter) || !Number.isInteger(alter)) return { fehler: "Bitte das Alter in ganzen Jahren eingeben." };
  const kandidaten = gruppen.filter((x) => x.alter && (mitGeschlecht ? x.geschlecht === geschlecht : !x.geschlecht));
  const g = kandidaten.find((x) => imAlter(x, alter));
  if (g) return { gruppe: g };
  const unten = Math.min(...kandidaten.map((x) => x.alter[0] ?? -Infinity));
  const oben = Math.max(...kandidaten.map((x) => x.alter[1] ?? Infinity));
  const spanne = `${Number.isFinite(unten) ? unten : "…"} bis ${Number.isFinite(oben) ? oben : "…"}`;
  return { fehler: `Für ${alter} Jahre gibt es keine Normgruppe (Tabelle: ${spanne} Jahre).` };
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
  if (e.status === "genau" && quelle.intervall) {
    const zeile = quelle.zeilen.findIndex((r) => Math.abs(r[0] - e.roh) < EPS);
    const iv = intervall(quelle, zeile, e.wert);
    if (iv) e.intervall = iv;
  }
  return e;
}

// Intervall zu einer Tabellenzeile, falls die Quelle eines nennt:
//   art "grenzen":        Unter- und Obergrenze stehen in der Tabelle
//   art "standardfehler": Tabellenwert ± z × faktor × Standardfehler
//                         (faktor rechnet den Standardfehler in T-Punkte um)
export function intervall(quelle, zeile, wert) {
  const iv = quelle.intervall;
  if (!iv) return null;
  const w = iv.werte[zeile];
  if (iv.art === "grenzen") return { unten: w[0], oben: w[1], niveau: iv.niveau };
  if (iv.art === "standardfehler") {
    const se = w * (iv.faktor ?? 1);
    return { unten: wert - iv.z * se, oben: wert + iv.z * se, niveau: iv.niveau, se };
  }
  throw new Error(`Unbekannte Intervallart ${iv.art}`);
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

// eingabe = { quelle: id, modus, wert, wahl: { art, geschlecht, alter } }
export function auswerten(def, eingabe) {
  const quelle = def.quellen.find((q) => q.id === eingabe.quelle);
  if (!quelle) return { fehler: { quelle: "Unbekannte Normgrundlage." } };
  if (quelle.verfuegbar === false) return { fehler: { quelle: quelle.grund } };
  const fehler = {};
  const roh = bildeRohwert(def, eingabe);
  if (roh.fehler) fehler.wert = roh.fehler;
  const g = bestimmeGruppe(quelle, eingabe.wahl);
  if (g.fehler) fehler.gruppe = g.fehler;
  if (Object.keys(fehler).length) return { fehler, quelle };
  if (quelle.abgleich === "raster") {
    const ras = rasterRohwert(def, quelle, roh.exakt);
    if (ras) {
      const ergebnis = schlageNach(quelle, g.gruppe.id, ras.roh);
      return { quelle, gruppe: g.gruppe, roh: roh.roh, exakt: roh.exakt, raster: ras, ergebnis };
    }
  }
  const ergebnis = schlageNach(quelle, g.gruppe.id, roh.roh);
  return { quelle, gruppe: g.gruppe, roh: roh.roh, exakt: roh.exakt, ergebnis };
}
