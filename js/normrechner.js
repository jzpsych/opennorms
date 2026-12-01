// normrechner.js – Oberfläche der Normrechner, eine Seite je Instrument.
// Bindet sich an <div class="normrechner" data-instrument="..."> und lädt
// daten/normen/<instrument>.json. Alles läuft im Browser; Eingaben verlassen
// das Gerät nicht.
//
// Aufbau wie der PID-5-Rechner: 1 Einstellungen (Normgrundlage, Eingabeart,
// Bezugsgruppe), 2 Eingabe (Gesamtwert oder Itemantworten), dann das Ergebnis
// als druckbarer Ergebnisbogen. Jede Normgrundlage bringt ihre Art des
// Punktwerts und höchstens ein Intervall mit; einen eigenen Schalter für
// Intervalle gibt es nicht.
//
// Die Texte stehen auf Deutsch in t(); auf englischen Seiten übersetzt sie
// sprache.js. Texte aus den Normdateien liest feld() in der Sprache der Seite.

import { auswerten, bereich, leseZahl, summenbereich, itemPlan, intervallArt, punktwertArt, prozentrangZu, KERN_VERSION } from "./normen-kern.js";
import { t, feld, gebietsschema } from "./sprache.js";

const wurzel = document.querySelector(".normrechner[data-instrument]");
const BASIS = new URL("../daten/normen/", import.meta.url);
const UEBERSICHT = new URL("../normwerte.html", import.meta.url).href;

const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const zahl = (x) => typeof x === "number" && Number.isFinite(x);
const fmt = (x, stellen = 0) => (zahl(x) ? x.toLocaleString(gebietsschema(), { minimumFractionDigits: stellen, maximumFractionDigits: stellen }) : "–");
const satz = (s) => (s ? (/[.!?]$/.test(s) ? s : s + ".") : "");
const mitLinks = (s) => esc(s).replace(/https?:\/\/[^\s<]+[^\s<.,;)]/g, (u) => `<a href="${u}">${u}</a>`);
// Literaturangabe; ihr Titel bleibt in der Sprache der Veröffentlichung
const zitat = (s) => `<span class="literaturangabe">${mitLinks(s)}</span>`;
const uebersichtLink = () => `<a href="${UEBERSICHT}">${t("Normwerte und Intervalle")}</a>`;

const BEZUG = {
  gesamt: t("Gesamtstichprobe"),
  geschlecht: t("nach Geschlecht"),
  alter: t("nach Alter"),
  geschlecht_alter: t("nach Geschlecht und Alter"),
};
const BEREICH = { leicht: t("leicht erhöht"), maessig: t("mäßig erhöht"), stark: t("stark erhöht") };

// Herkunft der Normgrundlage, wo sie mehr erklärt als die Art des Punktwerts
const GRUNDLAGE = {
  gemeinsame_metrik: {
    name: t("Gemeinsame Metrik"),
    text: t("Mehrere Fragebögen zum selben Merkmal sind über ein gemeinsames IRT-Modell auf eine T-Skala gebracht, die auf die Allgemeinbevölkerung bezogen ist. So lassen sich Werte verschiedener Fragebögen vergleichen."),
    link: "https://www.common-metrics.org/",
  },
  bayes: {
    name: t("Bayesianische Normen (normpipe)"),
    text: t("Die Normen sind mit normpipe berechnet. Das Verfahren schätzt die Verteilung der Rohwerte in jeder Bezugsgruppe bayesianisch und gibt an, wie genau die Normwerte sind."),
  },
};

// Arten des Punktwerts, erklärt auf der Seite „Normwerte und Intervalle“
const PUNKTWERT = {
  kumulativ: {
    kurz: t("kumulative Häufigkeitsverteilung"),
    name: t("T-Werte aus der kumulativen Häufigkeitsverteilung"),
    text: t("Der Prozentrang ist der Anteil der Normstichprobe mit gleichem oder niedrigerem Rohwert, der T-Wert der Wert der Normalverteilung mit diesem Prozentrang (Flächentransformation)."),
  },
  mitte: {
    kurz: t("Prozentrangmitte"),
    name: t("T-Werte aus der Prozentrangmitte"),
    text: t("Der Prozentrang ist der Anteil der Normstichprobe mit niedrigerem Rohwert plus die Hälfte des Anteils mit gleichem Rohwert, der T-Wert der Wert der Normalverteilung mit diesem Prozentrang (Flächentransformation)."),
  },
  linear: {
    kurz: t("linear nach Mittelwert und Standardabweichung"),
    name: t("Lineare T-Werte"),
    text: t("T = 50 + 10 × (Rohwert − Mittelwert) / Standardabweichung, mit Mittelwert und Standardabweichung der Normstichprobe. Die Form der Rohwertverteilung bleibt erhalten."),
  },
  modell: {
    kurz: t("modellbasiert"),
    name: t("Modellbasierte Schätzung des wahren Werts"),
    text: t("Ein Messmodell der Item-Response-Theorie schätzt aus dem Rohwert die Merkmalsausprägung der Person. Der T-Wert bezieht sich auf die Verteilung des Merkmals in der Bezugsgruppe: 50 ist ihr Mittelwert, 10 ihre Standardabweichung."),
  },
  prozentrang: {
    kurz: t("Prozentrangtabelle"),
    name: t("Prozentränge"),
    text: t("Die Tabelle nennt zu Prozenträngen die zugehörigen Rohwerte. Der Rechner gibt den Prozentrang oder Prozentrangbereich des Rohwerts an."),
  },
};

// Intervallarten, höchstens eine je Normgrundlage
const INTERVALL = {
  individuell: {
    name: t("Konfidenzintervall um den geschätzten wahren Wert"),
    kurz: (niveau) => t("{niveau}-%-Konfidenzintervall", { niveau }),
    text: t("Es berücksichtigt die Messungenauigkeit des Fragebogens; die Normwerte gelten dabei als fest."),
  },
  integriert: {
    name: t("Integriertes Intervall"),
    kurz: (niveau) => t("integriertes {niveau}-%-Intervall", { niveau }),
    text: t("Bereich für den wahren Wert der Person. Es berücksichtigt die Messungenauigkeit des Fragebogens und zusätzlich die Unsicherheit der Normwerte, die aus einer Stichprobe geschätzt sind."),
  },
};
const grossAnfang = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// Prozentrang für die Anzeige: unter 0,5 als „< 1“, ab 99,5 als „> 99“
function prWert(p) {
  if (p < 0.5) return "&lt;&nbsp;1";
  if (p >= 99.5) return "&gt;&nbsp;99";
  return fmt(p, 0);
}

// Prozentrang zu einem Ergebnis (prozentrangZu), kurz für die Tabelle oder als Satzteil
function prozentrangText(pr, kurz = false) {
  if (!pr) return "–";
  if (pr.status === "genau") return prWert(pr.wert);
  if (pr.status === "zwischen") {
    const [a, b] = [prWert(pr.von), prWert(pr.bis)];
    return a === b ? a : kurz ? `${a}–${b}` : t("zwischen {a} und {b}", { a, b });
  }
  const g = prWert(pr.grenze);
  if (pr.status === "ueber") return pr.grenze >= 99.5 ? g : kurz ? `≥&nbsp;${g}` : t("mindestens {g}", { g });
  if (pr.status === "unter") return pr.grenze < 0.5 ? g : kurz ? `≤&nbsp;${g}` : t("höchstens {g}", { g });
  return "–";
}

// Was der Prozentrang bedeutet, je nach Art des Punktwerts
const PROZENTRANG_BEDEUTUNG = {
  kumulativ: t("welcher Anteil der Bezugsgruppe einen niedrigeren oder gleichen Rohwert hat"),
  mitte: t("welcher Anteil der Bezugsgruppe einen niedrigeren Rohwert hat, zuzüglich der Hälfte des Anteils mit gleichem Rohwert"),
  modell: t("welcher Anteil der Bezugsgruppe eine niedrigere Merkmalsausprägung hat als die für die Person geschätzte"),
  prozentrang: t("welcher Anteil der Bezugsgruppe einen niedrigeren oder gleichen Wert hat"),
};

let def;
let plan;
let letztesErgebnis = null;
const zustand = {
  quelle: null, modus: "gesamt", wertModus: "summe", wert: "",
  art: "gesamt", geschlecht: "", alter: "", antworten: {}, beispiel: false,
};

const quelle = () => def.quellen.find((q) => q.id === zustand.quelle);
const verfuegbar = () => def.quellen.filter((q) => q.verfuegbar !== false);

// --------------------------------------------------------------------------
// Beschreibung der Normgrundlagen
// --------------------------------------------------------------------------

function bezugListe(q) {
  return q.bezugsgruppen.map((b) => (b === "gesamt" ? t("gesamt") : BEZUG[b])).join(", ");
}

function intervallKurz(q) {
  const iv = intervallArt(q);
  return iv ? INTERVALL[iv.typ].kurz(iv.niveau) : t("ohne Intervall");
}

function kurzinfo(q) {
  const pw = PUNKTWERT[punktwertArt(q)].kurz;
  const teile = [q.grundlage === "gemeinsame_metrik" ? t("gemeinsame Metrik, {pw}", { pw }) : q.grundlage === "bayes" ? t("{pw}, bayesianisch geschätzt", { pw }) : pw];
  if (zahl(q.n)) teile.push(`N = ${fmt(q.n)}`);
  teile.push(t("Bezugsgruppen: {liste}", { liste: bezugListe(q) }));
  teile.push(intervallKurz(q));
  return teile.join(" · ");
}

// Woher der Prozentrang im Ergebnis stammt
function prozentrangDoku(q) {
  const art = punktwertArt(q);
  if (art === "prozentrang") return null;
  if (art === "linear") return t("Nicht angegeben: Lineare T-Werte lassen sich nur bei normalverteilten Rohwerten in Prozentränge umrechnen.");
  if (art === "modell") return t("Anteil der Bezugsgruppe mit niedrigerer Merkmalsausprägung als der für die Person geschätzte Wert, aus dem T-Wert über die Normalverteilung berechnet.");
  const konvention = art === "mitte"
    ? t("Anteil der Normstichprobe mit niedrigerem Rohwert plus die Hälfte des Anteils mit gleichem Rohwert")
    : t("Anteil der Normstichprobe mit gleichem oder niedrigerem Rohwert");
  if (q.prozentraenge) return t("{konvention}, aus der Normtabelle.", { konvention });
  const teile = [t("{konvention}. Die Tabelle nennt T-Werte; der Rechner rechnet sie über die Normalverteilung in Prozentränge zurück.", { konvention })];
  if ((q.dezimalen_kennwert ?? 0) === 0) teile.push(t("Weil die Tabelle ganze T-Werte nennt, ist er auf etwa zwei Punkte genau."));
  return teile.join(" ");
}

function gruppenText(q) {
  const teile = [];
  const nText = (g) => (zahl(g.n) ? ` (n = ${fmt(g.n)})` : zahl(g.n_eff) ? ` (${t("effektives n = {n}", { n: fmt(g.n_eff) })})` : "");
  const gesamt = q.gruppen.find((g) => g.id === "gesamt");
  if (gesamt) teile.push(`${esc(feld(gesamt, "name"))}${nText(gesamt)}`);
  const nurGeschlecht = q.gruppen.filter((g) => g.geschlecht && !g.alter);
  if (nurGeschlecht.length) teile.push(nurGeschlecht.map((g) => `${esc(feld(g, "name"))}${nText(g)}`).join(", "));
  for (const [titel, filter] of [[t("nach Geschlecht und Alter"), (g) => g.geschlecht && g.alter], [t("nach Alter"), (g) => !g.geschlecht && g.alter]]) {
    const gs = q.gruppen.filter(filter);
    if (!gs.length) continue;
    const ns = gs.map((g) => g.n ?? g.n_eff).filter(zahl);
    const werte = { von: fmt(Math.min(...ns)), bis: fmt(Math.max(...ns)) };
    const effektiv = gs.some((g) => !zahl(g.n) && zahl(g.n_eff));
    const spanne = !ns.length ? "" : ` (${effektiv ? t("effektives n = {von} bis {bis}", werte) : t("n = {von} bis {bis}", werte)})`;
    teile.push(t("{anzahl} Gruppen {titel}", { anzahl: gs.length, titel }) + spanne);
  }
  return teile.join("; ");
}

function dokuHTML(q) {
  const g = GRUNDLAGE[q.grundlage];
  const pw = PUNKTWERT[punktwertArt(q)];
  const iv = intervallArt(q);
  const zeilen = [];
  const text = (name) => feld(q, name);
  if (g) zeilen.push([t("Art"), `<b>${esc(g.name)}.</b> ${esc(g.text)}${g.link ? ` ${t("Mehr dazu:")} ${mitLinks(g.link)}` : ""}`]);
  zeilen.push([t("Punktwert"), `<b>${esc(pw.name)}.</b> ${esc(pw.text)}`]);
  if (text("methode")) zeilen.push([t("Verfahren"), esc(satz(text("methode")))]);
  if (text("stichprobe")) zeilen.push([t("Stichprobe"), esc(satz(text("stichprobe")))]);
  zeilen.push([t("Bezugsgruppen"), gruppenText(q) + "."]);
  const pr = prozentrangDoku(q);
  if (pr) zeilen.push([t("Prozentrang"), esc(pr)]);
  const erklaerung = iv ? feld(iv, "erklaerung") : null;
  zeilen.push([t("Intervall"), iv
    ? `<b>${esc(INTERVALL[iv.typ].name)}.</b> ${esc(INTERVALL[iv.typ].text)}${erklaerung ? " " + esc(satz(erklaerung)) : ""}`
    : t("Keines. Die Tabelle nennt Punktwerte; die Messungenauigkeit des Fragebogens ist darin nicht abgebildet.")]);
  if (text("fundstelle")) zeilen.push([t("Fundstelle"), esc(satz(text("fundstelle")))]);
  if (text("hinweis")) zeilen.push([t("Hinweis"), esc(satz(text("hinweis")))]);
  if (text("zitation")) zeilen.push([t("Quelle"), zitat(text("zitation"))]);
  if (text("erzeugt_mit")) zeilen.push([t("Berechnet mit"), mitLinks(text("erzeugt_mit"))]);
  zeilen.push([t("Überblick"), t("Alle Arten von Punktwerten und Intervallen: {link}", { link: uebersichtLink() })]);
  return `<dl class="nr-doku-liste">${zeilen.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("")}</dl>`;
}

// --------------------------------------------------------------------------
// Formular
// --------------------------------------------------------------------------

function radios(name, optionen, aktuell) {
  return optionen.map(([wert, text, zusatz]) =>
    `<label class="pr-wahl"><input type="radio" name="${name}" value="${esc(wert)}"${String(aktuell) === String(wert) ? " checked" : ""}>` +
    ` <span>${text}${zusatz ? ` <span class="pr-leise">${zusatz}</span>` : ""}</span></label>`).join("");
}

function grundlagenHTML() {
  return def.quellen.map((q) => {
    const aus = q.verfuegbar === false;
    return `<div class="nr-grundlage${aus ? " nr-aus" : ""}">
      <label class="pr-wahl"><input type="radio" name="quelle" value="${esc(q.id)}"${q.id === zustand.quelle ? " checked" : ""}${aus ? " disabled" : ""}>
        <span><b>${esc(feld(q, "titel"))}</b> <span class="pr-leise">${esc(feld(q, "kurz"))}</span><br>
        <span class="pr-leise">${aus ? `${t("Noch nicht verfügbar.")} ${esc(feld(q, "grund"))}` : esc(kurzinfo(q))}</span></span></label>
      <details class="nr-doku"><summary>${t("Was steckt dahinter?")}</summary>${dokuHTML(q)}</details>
    </div>`;
  }).join("");
}

function bezugHTML() {
  const q = quelle();
  if (!q.bezugsgruppen.includes(zustand.art)) zustand.art = q.bezugsgruppen[0];
  return radios("art", q.bezugsgruppen.map((b) => [b, BEZUG[b]]), zustand.art);
}

function personHTML() {
  const q = quelle();
  const mitAlter = zustand.art === "alter" || zustand.art === "geschlecht_alter";
  const mitGeschlecht = zustand.art === "geschlecht" || zustand.art === "geschlecht_alter";
  const geschlechtHilfe = q.bezugsgruppen.includes("gesamt")
    ? t("Die Normtabelle unterscheidet nur Frauen und Männer. Für Personen, die sich keinem der beiden Geschlechter zuordnen, die Gesamtstichprobe als Bezugsgruppe wählen.")
    : t("Die Normtabelle unterscheidet nur Frauen und Männer.");
  return `
    <label class="pr-feld"${mitAlter ? "" : " hidden"}>${t("Alter der Person in Jahren")}
      <input type="number" name="alter" min="0" max="120" step="1" inputmode="numeric" value="${esc(zustand.alter)}" aria-describedby="nr-f-alter">
      <span class="pr-fehler" id="nr-f-alter" aria-live="polite"></span>
    </label>
    <fieldset class="pr-gruppe"${mitGeschlecht ? "" : " hidden"}><legend>${t("Geschlecht der Person")}</legend>
      ${radios("geschlecht", [["w", t("weiblich")], ["m", t("männlich")]], zustand.geschlecht)}
      <span class="pr-fehler" id="nr-f-geschlecht" aria-live="polite"></span>
      <p class="pr-hilfe">${geschlechtHilfe}</p>
    </fieldset>`;
}

function formularHTML() {
  return `
  <form class="pr-form" novalidate>
    <section class="pr-karte" aria-labelledby="nr-s1">
      <h2 id="nr-s1" class="pr-schritt"><span aria-hidden="true">1</span> ${t("Einstellungen")}</h2>
      <div class="pr-beispiel-zeile">
        <button type="button" class="btn btn-outline-secondary btn-sm" data-aktion="beispiel">${t("Beispielwerte eintragen")}</button>
        <span class="pr-leise">${t("Eine erfundene Person, um den Rechner auszuprobieren.")}</span>
      </div>
      <fieldset class="pr-gruppe pr-breit"><legend>${t("Normgrundlage")}</legend>
        <div class="nr-grundlagen">${grundlagenHTML()}</div>
        <p class="pr-hilfe">${t("Was die Arten von Normwerten und Intervallen unterscheidet, steht unter {link}.", { link: uebersichtLink() })}</p>
      </fieldset>
      <div class="pr-spalten">
        ${plan ? `<fieldset class="pr-gruppe"><legend>${t("Eingabe")}</legend>${radios("modus", [
          ["gesamt", def.rohwert.art === "mittelwert" ? t("Gesamtwert (Mittel- oder Summenwert)") : t("Gesamtwert (Summenwert)")],
          ["items", t("Itemantworten vom Bogen übertragen")]], zustand.modus)}</fieldset>` : ""}
        <fieldset class="pr-gruppe"><legend>${t("Bezugsgruppe der Normwerte")}</legend><div class="nr-bezug">${bezugHTML()}</div></fieldset>
      </div>
      <div class="pr-person"${zustand.art === "gesamt" ? " hidden" : ""}>${personHTML()}</div>
    </section>
    <section class="pr-karte" aria-labelledby="nr-s2">
      <h2 id="nr-s2" class="pr-schritt"><span aria-hidden="true">2</span> ${t("Eingabe")}</h2>
      <div id="nr-eingabe"></div>
    </section>
    <div class="pr-aktionen">
      <button type="submit" class="btn btn-primary pr-knopf">${t("Auswerten")}</button>
      <span class="pr-status" role="status" aria-live="polite"></span>
    </div>
  </form>
  <section id="nr-ergebnis" class="pr-ergebnis" hidden tabindex="-1" aria-labelledby="nr-ergebnis-titel"></section>`;
}

function gesamtHTML() {
  const r = def.rohwert;
  const { summeMin, summeMax } = summenbereich(r);
  const modusWahl = r.art === "mittelwert"
    ? `<fieldset class="pr-gruppe pr-zeile"><legend>${t("Eingabe als")}</legend>${radios("wertModus", [["mittelwert", t("Mittelwert")], ["summe", t("Summenwert")]], zustand.wertModus)}</fieldset>`
    : "";
  const bereichText = zustand.wertModus === "mittelwert"
    ? t("{von} bis {bis}", { von: fmt(r.item_min, r.dezimalen), bis: fmt(r.item_max, r.dezimalen) })
    : t("{von} bis {bis}", { von: summeMin, bis: summeMax });
  const bezeichnung = esc(feld(r, "bezeichnung"));
  const beschriftung = zustand.wertModus === "mittelwert" ? t("{bezeichnung} (Mittelwert)", { bezeichnung }) : r.art === "mittelwert" ? t("Summe der Itemantworten") : bezeichnung;
  return `${modusWahl}
    <label class="pr-feld nr-gesamtfeld">${beschriftung}
      <input type="text" name="wert" inputmode="decimal" autocomplete="off" value="${esc(zustand.wert)}" aria-describedby="nr-wert-hilfe nr-f-wert">
      <span class="pr-hilfe" id="nr-wert-hilfe">${t("{erklaerung}; möglich sind {bereich}.", { erklaerung: esc(feld(r, "erklaerung")), bereich: bereichText })}</span>
      <span class="pr-fehler" id="nr-f-wert" aria-live="polite"></span>
    </label>`;
}

function itemsHTML() {
  const ie = def.rohwert.itemeingabe;
  const a = zustand.antworten;
  const bloecke = plan.bloecke.map((b, i) => {
    const nummern = b.items;
    let raster = "";
    for (let start = 0; start < nummern.length; start += 10) {
      const teil = nummern.slice(start, start + 10);
      const felder = teil.map((nr) => {
        const it = plan.items.find((x) => x.nr === nr);
        const name = it.umgepolt ? t("Item {nr}, wird umgepolt", { nr }) : t("Item {nr}", { nr });
        return `<label class="pr-item"><span>${nr}${it.umgepolt ? t("<sup>u</sup>") : ""}</span><input type="text" inputmode="numeric" maxlength="1" autocomplete="off" data-nr="${nr}" value="${esc(a[nr] ?? "")}" aria-label="${esc(name)}"></label>`;
      }).join("");
      const kopf = teil.length > 1 ? `${teil[0]}–${teil[teil.length - 1]}` : `${teil[0]}`;
      raster += `<div class="pr-itemzeile"><span class="pr-itemzeile-kopf">${kopf}</span>${felder}</div>`;
    }
    const titel = plan.bloecke.length > 1
      ? `<p class="nr-blocktitel">${t("Items {von} bis {bis}: Eingabe {min} bis {max}", { von: nummern[0], bis: nummern[nummern.length - 1], min: b.werte[0], max: b.werte[1] })}${b.punkte ? " " + t("(Punkte {punkte})", { punkte: b.punkte.join("-") }) : ""}</p>` : "";
    return `<div class="nr-block" data-block="${i}">${titel}<div class="pr-itemraster">${raster}</div></div>`;
  }).join("");
  const umgepolt = plan.items.some((it) => it.umgepolt) ? " " + t("<sup>u</sup> markiert Items, die der Rechner umpolt.") : "";
  return `
    <p class="pr-hilfe">${esc(feld(ie, "hinweis"))}${umgepolt} ${t("Nach jeder Ziffer springt die Eingabe zum nächsten Item; mit den Pfeiltasten wechseln Sie zwischen den Feldern.")}</p>
    <details class="pr-schnell"><summary>${t("Schnelleingabe: alle Antworten als Ziffernfolge einfügen")}</summary>
      <p class="pr-hilfe">${t("Ziffern in der Reihenfolge der Items ({n} Stück), Leerzeichen und Kommas werden ignoriert. Fehlende Antworten als Punkt oder Bindestrich.", { n: plan.items.length })}</p>
      <textarea rows="3" class="pr-schnellfeld" aria-label="${esc(t("Antworten als Ziffernfolge"))}"></textarea>
      <button type="button" class="btn btn-outline-secondary btn-sm" data-aktion="schnell">${t("Übernehmen")}</button>
    </details>
    ${bloecke}
    <p class="pr-zaehler" aria-live="polite"></p>
    <span class="pr-fehler" id="nr-f-items" aria-live="polite"></span>`;
}

function zeigeEingabe() {
  const ziel = wurzel.querySelector("#nr-eingabe");
  ziel.innerHTML = zustand.modus === "items" && plan ? itemsHTML() : gesamtHTML();
  if (zustand.modus === "items") zaehleItems();
}

function zeigeEinstellungen() {
  wurzel.querySelector(".nr-bezug").innerHTML = bezugHTML();
  const person = wurzel.querySelector(".pr-person");
  person.innerHTML = personHTML();
  person.hidden = zustand.art === "gesamt";
}

function zaehleItems() {
  const n = plan.items.length;
  const anzahl = plan.items.filter((it) => String(zustand.antworten[it.nr] ?? "").trim() !== "").length;
  const z = wurzel.querySelector(".pr-zaehler");
  if (z) z.textContent = t("{anzahl} von {n} Items beantwortet", { anzahl, n });
}

// --------------------------------------------------------------------------
// Ergebnis
// --------------------------------------------------------------------------

// T-Skala von 20 bis 80 mit den Bereichen ab 60, 65 und 70. Punkt für einen
// Tabellenwert, Balken für ein Intervall oder einen Bereich.
function tSkala(wert, von = null, bis = null) {
  const x = (w) => 20 + (Math.min(Math.max(w, 20), 80) - 20) * 10;
  const balken = zahl(von) && zahl(bis)
    ? `<line x1="${x(von)}" x2="${x(bis)}" y1="40" y2="40" class="nr-skala-intervall" stroke-width="${zahl(wert) ? 8 : 12}" stroke-linecap="round"/>`
    : "";
  const punkt = zahl(wert)
    ? `<circle cx="${x(wert)}" cy="40" r="8" fill="currentColor" class="nr-skala-punkt" stroke-width="2"/>`
    : "";
  const striche = [20, 30, 40, 50, 60, 70, 80].map((w) =>
    `<line x1="${x(w)}" x2="${x(w)}" y1="64" y2="70" stroke="currentColor"/><text x="${x(w)}" y="86" text-anchor="middle">${w}</text>`).join("");
  const beschreibung = zahl(wert)
    ? zahl(von)
      ? t("T-Wert {wert}, Intervall {von} bis {bis}", { wert: fmt(wert, 1), von: fmt(von, 1), bis: fmt(bis, 1) })
      : t("T-Wert {wert}", { wert: fmt(wert, 1) })
    : zahl(von) ? t("Bereich von T {von} bis {bis}", { von: fmt(von, 1), bis: fmt(bis, 1) }) : "";
  return `<svg class="nr-skala" viewBox="0 0 640 96" role="img" aria-label="${esc(t("Lage auf der T-Skala von 20 bis 80: {beschreibung}", { beschreibung }))}" xmlns="http://www.w3.org/2000/svg">
    <rect x="420" y="16" width="50" height="48" fill="#fdf0d5"/><rect x="470" y="16" width="50" height="48" fill="#f8c9a0"/>
    <rect x="520" y="16" width="100" height="48" fill="#f28e7a" fill-opacity="0.85"/>
    <g class="nr-skala-band"><text x="445" y="11" text-anchor="middle">${t("Skala|leicht")}</text><text x="495" y="11" text-anchor="middle">${t("Skala|mäßig")}</text><text x="570" y="11" text-anchor="middle">${t("Skala|stark erhöht")}</text></g>
    <line x1="320" x2="320" y1="16" y2="64" stroke="currentColor" stroke-opacity="0.6" stroke-dasharray="4 4"/>
    ${balken}${punkt}<line x1="20" x2="620" y1="64" y2="64" stroke="currentColor"/><g class="nr-skala-text">${striche}</g></svg>`;
}

function badge(w, stellen) {
  const b = bereich(zahl(w) ? Number(w.toFixed(stellen)) : w);
  return b ? `<span class="nr-band nr-band-${b}">${BEREICH[b]}</span>` : "";
}

function kennwertHTML(e) {
  const q = e.quelle;
  const r = e.ergebnis;
  const st = q.dezimalen_kennwert ?? 0;
  const dz = def.rohwert.dezimalen;
  const keineWerte = `<p>${t("Für diese Gruppe enthält die Tabelle keine Werte.")}</p>`;
  if (q.kennwert === "PR") {
    if (r.status === "genau") {
      return r.von === r.bis
        ? `<p class="nr-wert">${t("Prozentrang {pr}", { pr: r.von })}</p>`
        : `<p class="nr-wert">${t("Prozentrang {von} bis {bis}", { von: r.von, bis: r.bis })}</p><p class="pr-klein">${t("Mehrere Prozentränge der Tabelle haben denselben Skalenwert.")}</p>`;
    }
    if (r.status === "zwischen") return `<p class="nr-wert">${t("Prozentrang zwischen {von} und {bis}", { von: r.von, bis: r.bis })}</p><p class="pr-klein">${t("Der Wert liegt zwischen zwei Zeilen der Tabelle, die in Schritten von fünf Prozenträngen geführt ist.")}</p>`;
    if (r.status === "ueber") return `<p class="nr-wert">${t("Prozentrang über {grenze}", { grenze: r.grenze })}</p>`;
    if (r.status === "unter") return `<p class="nr-wert">${t("Prozentrang unter {grenze}", { grenze: r.grenze })}</p>`;
    return keineWerte;
  }
  const pr = prozentrangZu(q, r);
  const prText = pr ? `<p class="nr-prozentrang">${t("Prozentrang {pr}", { pr: prozentrangText(pr) })}</p>` : "";
  if (r.status === "genau") {
    const iv = r.intervall;
    const ivText = iv
      ? `<p class="nr-intervall">${esc(grossAnfang(INTERVALL[iv.typ].kurz(iv.niveau)))}: ${t("T&nbsp;{von} bis {bis}", { von: fmt(iv.unten, st), bis: fmt(iv.oben, st) })}</p>` : "";
    return `<p class="nr-wert">T&nbsp;=&nbsp;${fmt(r.wert, st)} ${badge(r.wert, st)}</p>${prText}${ivText}${tSkala(r.wert, iv?.unten, iv?.oben)}`;
  }
  if (r.status === "zwischen") {
    return `<p class="nr-wert">${t("T&nbsp;zwischen {von} und {bis}", { von: fmt(r.unten.wert, st), bis: fmt(r.oben.wert, st) })}</p>${prText}
      <p class="pr-klein">${t("Der Rohwert {roh} kommt in der Tabelle nicht vor. Die benachbarten Zeilen sind {unten} (T&nbsp;{tUnten}) und {oben} (T&nbsp;{tOben}).", {
        roh: fmt(e.roh, dz), unten: fmt(r.unten.roh, dz), tUnten: fmt(r.unten.wert, st), oben: fmt(r.oben.roh, dz), tOben: fmt(r.oben.wert, st) })}</p>${tSkala(null, r.unten.wert, r.oben.wert)}`;
  }
  if (r.status === "ueber") {
    return `<p class="nr-wert">T&nbsp;≥&nbsp;${fmt(r.grenze.wert, st)} ${badge(r.grenze.wert, st)}</p>${prText}
      <p class="pr-klein">${t("Der Rohwert liegt über dem höchsten Wert, den die Tabelle für diese Gruppe nennt ({roh}).", { roh: fmt(r.grenze.roh, dz) })}</p>${tSkala(null, r.grenze.wert, 80)}`;
  }
  if (r.status === "unter") {
    return `<p class="nr-wert">T&nbsp;≤&nbsp;${fmt(r.grenze.wert, st)}</p>${prText}
      <p class="pr-klein">${t("Der Rohwert liegt unter dem niedrigsten Wert der Tabelle ({roh}).", { roh: fmt(r.grenze.roh, dz) })}</p>${tSkala(null, 20, r.grenze.wert)}`;
  }
  return keineWerte;
}

function normwertZelle(e) {
  const q = e.quelle;
  const r = e.ergebnis;
  const st = q.dezimalen_kennwert ?? 0;
  if (q.kennwert === "PR") {
    if (r.status === "genau") return r.von === r.bis ? `PR ${r.von}` : `PR ${r.von}–${r.bis}`;
    if (r.status === "zwischen") return `PR ${r.von}–${r.bis}`;
    if (r.status === "ueber") return `PR &gt; ${r.grenze}`;
    if (r.status === "unter") return `PR &lt; ${r.grenze}`;
    return "–";
  }
  if (r.status === "genau") return `<b>${fmt(r.wert, st)}</b>`;
  if (r.status === "zwischen") return `${fmt(r.unten.wert, st)}–${fmt(r.oben.wert, st)}`;
  if (r.status === "ueber") return `≥ ${fmt(r.grenze.wert, st)}`;
  if (r.status === "unter") return `≤ ${fmt(r.grenze.wert, st)}`;
  return "–";
}

function rohwertText(e) {
  const r = def.rohwert;
  const ras = e.raster;
  const dz = r.dezimalen;
  const summe = e.items ? e.items.summe : zustand.wertModus === "summe" ? leseZahl(zustand.wert) : null;
  const umgerechnet = ras && Math.abs(ras.roh - e.roh) > 1e-9 ? t("in der Umrechnungstabelle als {roh} geführt", { roh: fmt(ras.roh, dz) }) : "";
  let text = fmt(e.roh, dz);
  if (r.art === "mittelwert" && zahl(summe)) {
    text += ` (${t("Summe {summe} ÷ {items} = {mittel}", { summe: fmt(summe), items: r.items, mittel: fmt(summe / r.items, 4) })}`;
    text += umgerechnet ? `; ${umgerechnet})` : ")";
  } else if (r.art === "mittelwert" && umgerechnet) {
    text += ` (${umgerechnet})`;
  }
  return text;
}

function tabelleHTML(e) {
  const q = e.quelle;
  const r = e.ergebnis;
  const st = q.dezimalen_kennwert ?? 0;
  const iv = r.intervall;
  const spalteKennwert = q.kennwert === "PR" ? t("Prozentrang") : t("T-Wert");
  // Neben T-Werten steht der Prozentrang, außer bei linearen T-Werten
  const mitPR = q.kennwert !== "PR" && punktwertArt(q) !== "linear";
  const einordnung = q.kennwert !== "PR" && r.status === "genau" ? (BEREICH[bereich(Number(r.wert.toFixed(st)))] ?? "–") : "–";
  const spalteIntervall = iv ? t("{niveau}-%-Intervall", { niveau: iv.niveau }) : t("Intervall");
  const [sRoh, sPR, sEin] = [t("Rohwert"), t("Prozentrang"), t("Einordnung")];
  // data-titel beschriftet die Werte, wenn die Tabelle auf schmalen Bildschirmen als Liste erscheint
  let zeilen = `<tr class="pr-gesamt"><th scope="row">${esc(feld(def.rohwert, "bezeichnung"))}</th><td class="num" data-titel="${sRoh}">${rohwertText(e)}</td>
    <td class="num" data-titel="${spalteKennwert}">${normwertZelle(e)}</td>${mitPR ? `<td class="num" data-titel="${sPR}">${prozentrangText(prozentrangZu(q, r), true)}</td>` : ""}<td class="num" data-titel="${spalteIntervall}">${iv ? `${fmt(iv.unten, st)}–${fmt(iv.oben, st)}` : "–"}</td><td data-titel="${sEin}">${einordnung}</td></tr>`;
  for (const s of e.items?.subskalen ?? []) {
    const bereichText = s.art === "mittelwert"
      ? t("{von} bis {bis}", { von: fmt(s.min, s.dezimalen), bis: fmt(s.max, s.dezimalen) })
      : t("{von} bis {bis}", { von: fmt(s.min), bis: fmt(s.max) });
    const art = s.art === "mittelwert" ? t("Mittelwert") : t("Summe");
    zeilen += `<tr><th scope="row">${esc(s.name)} <span class="pr-leise">(${t("{n} Items, {art} {bereich}", { n: s.items.length, art, bereich: bereichText })})</span></th>
      <td class="num" data-titel="${sRoh}">${fmt(s.roh, s.dezimalen)}</td><td colspan="${mitPR ? 4 : 3}" class="pr-leise">${t("keine Normen")}</td></tr>`;
  }
  return `<div class="pr-tabelle-rahmen" tabindex="0" role="region" aria-label="${esc(t("Ergebnistabelle"))}"><table class="pr-tabelle nr-werte"><thead><tr><th scope="col">${t("Skala")}</th><th scope="col" class="num">${sRoh}</th>
    <th scope="col" class="num">${spalteKennwert}</th>${mitPR ? `<th scope="col" class="num">${sPR}</th>` : ""}<th scope="col" class="num">${spalteIntervall}</th><th scope="col">${sEin}</th></tr></thead>
    <tbody>${zeilen}</tbody></table></div>`;
}

function hinweiseHTML(e) {
  const r = def.rohwert;
  const h = [];
  if (e.ergebnis.extrapoliert) h.push(t("Der Rohwert liegt in einem sehr seltenen Bereich, in dem die Normen über die beobachteten Werte hinaus fortgeschrieben sind. Der Normwert ist dort besonders unsicher."));
  if (e.raster && r.art === "mittelwert" && zustand.modus === "gesamt" && zustand.wertModus === "mittelwert" && Math.abs(e.raster.moeglich - e.exakt) > 0.0051) {
    h.push(t("Der eingegebene Mittelwert ist bei {items} vollständig beantworteten Items nicht möglich. Verwendet wird der nächste mögliche Wert.", { items: r.items }));
  }
  return h.map((text) => `<div class="pr-hinweis">${esc(text)}</div>`).join("");
}

function fussnotenHTML(e) {
  const q = e.quelle;
  const iv = e.ergebnis.intervall;
  const art = punktwertArt(q);
  const pr = prozentrangZu(q, e.ergebnis);
  const teile = [];
  if (iv) {
    const erklaerung = feld(intervallArt(q), "erklaerung");
    teile.push(`${grossAnfang(INTERVALL[iv.typ].kurz(iv.niveau))}: ${INTERVALL[iv.typ].text}${erklaerung ? " " + satz(erklaerung) : ""}`);
  } else if (q.kennwert !== "PR" && e.ergebnis.status === "genau" && !intervallArt(q)) {
    teile.push(t("Die Tabelle nennt Punktwerte ohne Intervall; die Messungenauigkeit des Fragebogens ist darin nicht abgebildet."));
  }
  if (pr?.herkunft === "umgerechnet") {
    teile.push(art === "modell"
      ? t("Der Prozentrang folgt aus dem T-Wert über die Normalverteilung, die das Messmodell für das Merkmal annimmt.")
      : (q.dezimalen_kennwert ?? 0) === 0
        ? t("Der Prozentrang ist aus dem T-Wert der Tabelle über die Normalverteilung zurückgerechnet und bei ganzzahligen T-Werten auf etwa zwei Punkte genau.")
        : t("Der Prozentrang ist aus dem T-Wert der Tabelle über die Normalverteilung zurückgerechnet."));
  }
  if (q.kennwert !== "PR") teile.push(t("Einordnung nach den üblichen Orientierungswerten: ab T 60 leicht, ab T 65 mäßig, ab T 70 stark erhöht."));
  if (e.items?.subskalen?.length) teile.push(t("Für die Subskalen gibt es keine Normen; angegeben sind ihre Rohwerte."));
  return `<p class="pr-klein">${teile.map(esc).join(" ")}</p>`;
}

function lesehilfeHTML(q) {
  const art = punktwertArt(q);
  const pr = PROZENTRANG_BEDEUTUNG[art];
  const absaetze = [];
  if (q.kennwert !== "PR") {
    absaetze.push(t("Der <b>T-Wert</b> beschreibt, wie der Rohwert im Vergleich zur Bezugsgruppe liegt: T&nbsp;50 entspricht dem Median der Bezugsgruppe, zehn T-Punkte einer Standardabweichung. Ab T&nbsp;60 gilt ein Wert üblicherweise als leicht, ab T&nbsp;65 als mäßig und ab T&nbsp;70 als stark erhöht."));
  }
  if (pr) absaetze.push(t("Der <b>Prozentrang</b> gibt an, {bedeutung}.", { bedeutung: pr }));
  absaetze.push(t("Ein <b>Intervall</b> zeigt, wie genau ein Wert ist. Wo eine Normgrundlage keines liefert, ist der Wert trotzdem nur eine Schätzung. Kurze Fragebögen messen ungenauer als lange."));
  absaetze.push(t("Was die Arten von Punktwerten und Intervallen unterscheidet, erklärt die Seite {link}.", { link: uebersichtLink() }));
  absaetze.push(t("Normwerte unterstützen die fachkundige Interpretation. Sie stellen keine Diagnose."));
  return `<div class="nr-lesehilfe">${absaetze.map((a) => `<p>${a}</p>`).join("")}</div>`;
}

function ergebnisHTML(e) {
  const q = e.quelle;
  const datum = new Date().toLocaleDateString(gebietsschema(), { year: "numeric", month: "long", day: "numeric" });
  const eingabe = e.items ? t("Itemantworten ({beantwortet} von {n} Items)", { beantwortet: e.items.beantwortet, n: e.items.n }) : t("Gesamtwert");
  const fundstelle = feld(e.gruppe, "fundstelle") ?? feld(q, "fundstelle");
  const nText = zahl(e.gruppe.n) ? ` (n&nbsp;=&nbsp;${fmt(e.gruppe.n)})` : zahl(e.gruppe.n_eff) ? ` (${t("effektives n&nbsp;=&nbsp;{n}", { n: fmt(e.gruppe.n_eff) })})` : "";
  const instrument = esc(feld(def, "instrument"));
  const norm = `${esc(feld(q, "titel"))}, ${esc(feld(q, "kurz"))}${fundstelle ? `, ${esc(fundstelle)}` : ""}`;
  return `<div class="pr-ergebnis-kopf">
      <div>${zustand.beispiel ? `<p class="pr-beispiel-marke">${t("Beispieldaten einer erfundenen Person")}</p>` : ""}
        <h2 id="nr-ergebnis-titel">${t("Ergebnis: {instrument}", { instrument })}</h2>
        <p class="pr-meta">${t("Eingabe: {eingabe}", { eingabe })}<br>
          ${t("Normgrundlage: {norm}", { norm })}<br>
          ${t("Bezugsgruppe: {gruppe}", { gruppe: esc(feld(e.gruppe, "name")) + nText })}<br>
          ${t("Ausgewertet am {datum}.", { datum })}</p></div>
      <label class="pr-chiffre">${t("Chiffre oder Notiz für den Ausdruck")} <input type="text" maxlength="60" autocomplete="off"></label>
    </div>
    <div class="nr-kennwert">${kennwertHTML(e)}</div>
    ${hinweiseHTML(e)}
    <h3>${t("Werte")}</h3>
    ${tabelleHTML(e)}
    ${fussnotenHTML(e)}
    <details class="nr-doku nr-doku-ergebnis"><summary>${t("Normgrundlage: Was steckt dahinter?")}</summary>${dokuHTML(q)}</details>
    <details class="nr-doku nr-doku-ergebnis"><summary>${t("So lesen Sie das Ergebnis")}</summary>${lesehilfeHTML(q)}</details>
    <div class="pr-quelle">
      <p><b>${t("Normen:")}</b> ${zitat(feld(q, "zitation"))}</p>
      <p><b>${t("Auswertung:")}</b> ${t("Open Norms, Normrechner {instrument}, Version {version} (opennorms.org). Berechnet im Browser; die Eingaben wurden nicht übertragen oder gespeichert.", { instrument, version: esc(KERN_VERSION) })}</p>
    </div>
    <div class="pr-aktionen pr-nicht-drucken">
      <button type="button" class="btn btn-primary" data-aktion="drucken">${t("Drucken oder als PDF speichern")}</button>
      <button type="button" class="btn btn-outline-secondary" data-aktion="neu">${t("Neue Auswertung")}</button>
    </div>`;
}

// --------------------------------------------------------------------------
// Auswerten
// --------------------------------------------------------------------------

function setzeFehler(id, text, feldElement) {
  const el = wurzel.querySelector("#" + id);
  if (el) el.textContent = text || "";
  if (feldElement && text) feldElement.classList.add("pr-ungueltig");
}

function rechne({ scrollen = true } = {}) {
  const status = wurzel.querySelector(".pr-status");
  wurzel.querySelectorAll(".pr-form .pr-fehler").forEach((el) => { el.textContent = ""; });
  wurzel.querySelectorAll(".pr-ungueltig").forEach((el) => el.classList.remove("pr-ungueltig"));
  const alter = leseZahl(zustand.alter);
  const eingabe = {
    quelle: zustand.quelle,
    wahl: { art: zustand.art, geschlecht: zustand.geschlecht, alter: Number.isNaN(alter) ? NaN : alter },
  };
  if (zustand.modus === "items" && plan) {
    eingabe.modus = "items";
    eingabe.antworten = zustand.antworten;
  } else {
    eingabe.modus = def.rohwert.art === "mittelwert" ? zustand.wertModus : "summe";
    eingabe.wert = leseZahl(zustand.wert);
  }
  const e = auswerten(def, eingabe);
  if (e.fehler) {
    const f = e.fehler;
    if (f.wert) setzeFehler("nr-f-wert", f.wert === "leer" ? t("Bitte einen Wert eingeben.") : f.wert, wurzel.querySelector('[name="wert"]'));
    if (f.items) {
      setzeFehler("nr-f-items", f.items === "leer" ? t("Bitte die Antworten eintragen.") : f.items);
      for (const nr of e.items?.ungueltig ?? []) wurzel.querySelector(`[data-nr="${nr}"]`)?.classList.add("pr-ungueltig");
      if (e.items && e.items.fehlend.length && e.items.fehlend.length < e.items.n) {
        for (const nr of e.items.fehlend) wurzel.querySelector(`[data-nr="${nr}"]`)?.classList.add("pr-ungueltig");
      }
    }
    if (f.gruppe) {
      if (f.gruppe === "geschlecht") setzeFehler("nr-f-geschlecht", t("Bitte auswählen."));
      else if (f.gruppe === "alter") setzeFehler("nr-f-alter", t("Bitte das Alter in Jahren eingeben."), wurzel.querySelector('[name="alter"]'));
      else setzeFehler("nr-f-alter", f.gruppe, wurzel.querySelector('[name="alter"]'));
    }
    if (f.quelle) status.textContent = f.quelle;
    else status.textContent = t("Bitte die markierten Angaben prüfen.");
    wurzel.querySelector(".pr-ungueltig, .pr-form .pr-fehler:not(:empty)")?.scrollIntoView({ behavior: "smooth", block: "center" });
    return;
  }
  letztesErgebnis = e;
  const ziel = wurzel.querySelector("#nr-ergebnis");
  ziel.innerHTML = ergebnisHTML(e);
  ziel.hidden = false;
  status.textContent = "";
  if (scrollen) {
    ziel.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
    ziel.focus({ preventScroll: true });
  }
}

function ergebnisVeraltet() {
  zustand.beispiel = false;
  const ziel = wurzel.querySelector("#nr-ergebnis");
  if (ziel && !ziel.hidden) {
    ziel.hidden = true;
    wurzel.querySelector(".pr-status").textContent = t("Eingaben geändert: bitte erneut auswerten.");
  }
}

function ladeBeispiel() {
  const q = verfuegbar()[0];
  const art = ["geschlecht_alter", "alter", "geschlecht", "gesamt"].find((a) => q.bezugsgruppen.includes(a));
  Object.assign(zustand, {
    quelle: q.id, art, geschlecht: "w", alter: "34",
    modus: plan ? "items" : "gesamt", wertModus: def.rohwert.art === "mittelwert" ? "mittelwert" : "summe", wert: "",
  });
  zustand.antworten = Object.fromEntries(Object.entries(def.rohwert.itemeingabe?.beispiel ?? {}).map(([k, v]) => [Number(k), String(v)]));
  wurzel.innerHTML = formularHTML();
  zeigeEingabe();
  zustand.beispiel = true;
}

// --------------------------------------------------------------------------
// Ereignisse
// --------------------------------------------------------------------------

function binde() {
  wurzel.addEventListener("change", (ev) => {
    const el = ev.target;
    if (el.name === "quelle") {
      zustand.quelle = el.value;
      zeigeEinstellungen();
      ergebnisVeraltet();
    } else if (el.name === "modus") { zustand.modus = el.value; zeigeEingabe(); ergebnisVeraltet(); }
    else if (el.name === "wertModus") { zustand.wertModus = el.value; zeigeEingabe(); ergebnisVeraltet(); }
    else if (el.name === "art") { zustand.art = el.value; zeigeEinstellungen(); ergebnisVeraltet(); }
    else if (el.name === "geschlecht") { zustand.geschlecht = el.value; ergebnisVeraltet(); }
  });

  wurzel.addEventListener("input", (ev) => {
    const el = ev.target;
    if (el.name === "alter") { zustand.alter = el.value; ergebnisVeraltet(); return; }
    if (el.name === "wert") { zustand.wert = el.value; el.classList.remove("pr-ungueltig"); ergebnisVeraltet(); return; }
    if (el.dataset.nr) {
      const v = el.value.trim();
      zustand.antworten[Number(el.dataset.nr)] = v;
      el.classList.remove("pr-ungueltig");
      zaehleItems();
      ergebnisVeraltet();
      if (v !== "") {
        const felder = [...wurzel.querySelectorAll("[data-nr]")];
        const naechstes = felder[felder.indexOf(el) + 1];
        if (naechstes) { naechstes.focus(); naechstes.select(); }
      }
    }
  });

  wurzel.addEventListener("keydown", (ev) => {
    const el = ev.target;
    if (!el.dataset || !el.dataset.nr) return;
    const felder = [...wurzel.querySelectorAll("[data-nr]")];
    const i = felder.indexOf(el);
    const geh = (k) => { const ziel = felder[k]; if (ziel) { ev.preventDefault(); ziel.focus(); ziel.select(); } };
    if (ev.key === "Backspace" && el.value === "") geh(i - 1);
    else if (ev.key === "ArrowRight") geh(i + 1);
    else if (ev.key === "ArrowLeft") geh(i - 1);
    else if (ev.key === "ArrowDown") geh(i + 10);
    else if (ev.key === "ArrowUp") geh(i - 10);
  });

  wurzel.addEventListener("submit", (ev) => { ev.preventDefault(); rechne(); });

  wurzel.addEventListener("click", (ev) => {
    const knopf = ev.target.closest("[data-aktion]");
    if (!knopf) return;
    const aktion = knopf.dataset.aktion;
    if (aktion === "beispiel") {
      ladeBeispiel();
      rechne();
    } else if (aktion === "schnell") {
      const text = wurzel.querySelector(".pr-schnellfeld").value.replace(/[\s,;]/g, "");
      plan.items.forEach((it, k) => {
        const c = text[k];
        zustand.antworten[it.nr] = c === undefined || c === "." || c === "-" ? "" : c;
      });
      zeigeEingabe();
      ergebnisVeraltet();
    } else if (aktion === "drucken") {
      window.print();
    } else if (aktion === "neu") {
      zustand.beispiel = false;
      zustand.antworten = {};
      zustand.wert = "";
      zeigeEingabe();
      const ziel = wurzel.querySelector("#nr-ergebnis");
      ziel.hidden = true;
      ziel.innerHTML = "";
      wurzel.querySelector(".pr-status").textContent = "";
      wurzel.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  });

  // Im Ausdruck die aufgeklappten Erläuterungen zeigen
  let geoeffnet = [];
  window.addEventListener("beforeprint", () => {
    geoeffnet = [...wurzel.querySelectorAll("#nr-ergebnis details:not([open])")];
    geoeffnet.forEach((d) => { d.open = true; });
  });
  window.addEventListener("afterprint", () => { geoeffnet.forEach((d) => { d.open = false; }); geoeffnet = []; });
}

// --------------------------------------------------------------------------
// Start
// --------------------------------------------------------------------------

async function start() {
  if (!wurzel) return;
  try {
    const antwort = await fetch(new URL(`${wurzel.dataset.instrument}.json`, BASIS));
    if (!antwort.ok) throw new Error(t("Normdaten konnten nicht geladen werden ({status})", { status: antwort.status }));
    def = await antwort.json();
  } catch (e) {
    wurzel.innerHTML = `<p class="pr-hinweis">${t("Der Rechner konnte nicht geladen werden ({meldung}). Bitte die Seite über einen Webserver öffnen, nicht als Datei.", { meldung: esc(e.message) })}</p>`;
    return;
  }
  plan = itemPlan(def);
  const q = verfuegbar()[0];
  if (!q) {
    wurzel.innerHTML = `<div class="pr-karte"><p>${t("Für dieses Instrument ist noch keine Normgrundlage verfügbar.")}</p>${grundlagenHTML()}</div>`;
    return;
  }
  zustand.quelle = q.id;
  zustand.art = q.bezugsgruppen[0];
  zustand.wertModus = def.rohwert.art === "mittelwert" ? "mittelwert" : "summe";
  wurzel.innerHTML = formularHTML();
  zeigeEingabe();
  binde();
  wurzel.dataset.kern = KERN_VERSION;
  wurzel.dataset.bereit = "1";
}

start();
