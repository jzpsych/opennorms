// normrechner.js – Oberfläche der Normrechner, eine Seite je Instrument.
// Bindet sich an <div class="normrechner" data-instrument="..."> und lädt
// daten/normen/<instrument>.json. Alles läuft im Browser; Eingaben verlassen
// das Gerät nicht.
//
// Aufbau wie der PID-5-Rechner: 1 Einstellungen (Normgrundlage, Intervall,
// Eingabeart, Bezugsgruppe), 2 Eingabe (Gesamtwert oder Itemantworten),
// dann das Ergebnis als druckbarer Ergebnisbogen.

import { auswerten, bereich, leseZahl, summenbereich, itemPlan, intervallArten, KERN_VERSION } from "./normen-kern.js";

const wurzel = document.querySelector(".normrechner[data-instrument]");
const BASIS = new URL("../daten/normen/", import.meta.url);

const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const zahl = (x) => typeof x === "number" && Number.isFinite(x);
const fmt = (x, stellen = 0) => (zahl(x) ? x.toLocaleString("de-DE", { minimumFractionDigits: stellen, maximumFractionDigits: stellen }) : "–");
const satz = (s) => (s ? (/[.!?]$/.test(s) ? s : s + ".") : "");
const mitLinks = (s) => esc(s).replace(/https?:\/\/[^\s<]+[^\s<.,;)]/g, (u) => `<a href="${u}">${u}</a>`);

const BEZUG = {
  gesamt: "Gesamtstichprobe",
  geschlecht: "nach Geschlecht",
  alter: "nach Alter",
  geschlecht_alter: "nach Geschlecht und Alter",
};
const BEREICH = { leicht: "leicht erhöht", maessig: "mäßig erhöht", stark: "stark erhöht" };

// Arten von Normgrundlagen
const GRUNDLAGE = {
  verteilung: {
    kurz: "verteilungsbasiert",
    name: "Verteilungsbasierte Normen",
    text: "Die Normwerte beruhen auf der beobachteten Verteilung der Rohwerte in der Normstichprobe. Sie sind Punktwerte ohne Angabe ihrer Genauigkeit.",
  },
  modell: {
    kurz: "modellbasiert",
    name: "Modellbasierte Normen",
    text: "Die Normwerte sind Schätzungen aus einem Messmodell der Item-Response-Theorie, das in der Normstichprobe geschätzt wurde. Zu jedem Wert gehört ein Intervall für die Messgenauigkeit.",
  },
  gemeinsame_metrik: {
    kurz: "gemeinsame Metrik",
    name: "Gemeinsame Metrik",
    text: "Mehrere Fragebögen zum selben Merkmal sind über ein gemeinsames IRT-Modell auf eine T-Skala gebracht, die auf die Allgemeinbevölkerung bezogen ist. So lassen sich Werte verschiedener Fragebögen vergleichen.",
  },
  bayes: {
    kurz: "normpipe",
    name: "Bayesianische Normen (normpipe)",
    text: "Die Normen sind mit normpipe berechnet, einem bayesianischen Verfahren, das zu jedem Normwert angibt, wie genau er ist: für den Messfehler der Person, für die Unsicherheit der Normen und für beides zusammen.",
  },
};

// Intervallarten
const INTERVALL = {
  individuell: {
    name: "Individuell",
    kurz: "Messfehler der Person",
    text: "Bereich für den wahren Wert der Person, der die Messungenauigkeit des Fragebogens berücksichtigt; die Normwerte gelten dabei als fest.",
  },
  normwert: {
    name: "Normbezogen",
    kurz: "Unsicherheit des Normwerts",
    text: "Bereich für den Normwert dieses Rohwerts, der berücksichtigt, dass die Normen aus einer Stichprobe geschätzt sind.",
  },
  integriert: {
    name: "Integriert",
    kurz: "Messfehler und Normunsicherheit",
    text: "Bereich für den wahren Wert der Person, der die Messungenauigkeit und die Unsicherheit der Normen zusammen berücksichtigt.",
  },
};
const intervallName = (id) => INTERVALL[id]?.name ?? id;

const PROZENTRANG = {
  kumulativ: "kumulativ: Anteil der Normstichprobe mit gleichem oder niedrigerem Rohwert",
  mitte: "Mitte: Anteil der Normstichprobe mit niedrigerem Rohwert plus die Hälfte des Anteils mit gleichem Rohwert",
};

let def;
let plan;
let letztesErgebnis = null;
const zustand = {
  quelle: null, intervall: null, modus: "gesamt", wertModus: "summe", wert: "",
  art: "gesamt", geschlecht: "", alter: "", antworten: {}, beispiel: false,
};

const quelle = () => def.quellen.find((q) => q.id === zustand.quelle);
const verfuegbar = () => def.quellen.filter((q) => q.verfuegbar !== false);

// --------------------------------------------------------------------------
// Beschreibung der Normgrundlagen
// --------------------------------------------------------------------------

function bezugListe(q) {
  return q.bezugsgruppen.map((b) => (b === "gesamt" ? "gesamt" : BEZUG[b])).join(", ");
}

function intervallKurz(q) {
  const arten = intervallArten(q);
  if (!arten.length) return "ohne Intervall";
  if (arten.length === 1) return `mit ${arten[0].niveau}-%-Intervall`;
  return `${arten.length} Intervallarten`;
}

function kurzinfo(q) {
  const teile = [GRUNDLAGE[q.grundlage]?.kurz];
  if (zahl(q.n)) teile.push(`N = ${fmt(q.n)}`);
  teile.push(`Bezugsgruppen: ${bezugListe(q)}`);
  teile.push(intervallKurz(q));
  return teile.filter(Boolean).join(" · ");
}

function gruppenText(q) {
  const teile = [];
  const nText = (g) => (zahl(g.n) ? ` (n = ${fmt(g.n)})` : zahl(g.n_eff) ? ` (effektives n = ${fmt(g.n_eff)})` : "");
  const gesamt = q.gruppen.find((g) => g.id === "gesamt");
  if (gesamt) teile.push(`${esc(gesamt.name)}${nText(gesamt)}`);
  const nurGeschlecht = q.gruppen.filter((g) => g.geschlecht && !g.alter);
  if (nurGeschlecht.length) teile.push(nurGeschlecht.map((g) => `${esc(g.name)}${nText(g)}`).join(", "));
  for (const [titel, filter] of [["nach Geschlecht und Alter", (g) => g.geschlecht && g.alter], ["nach Alter", (g) => !g.geschlecht && g.alter]]) {
    const gs = q.gruppen.filter(filter);
    if (!gs.length) continue;
    const ns = gs.map((g) => g.n ?? g.n_eff).filter(zahl);
    const spanne = ns.length ? ` (n = ${fmt(Math.min(...ns))} bis ${fmt(Math.max(...ns))})` : "";
    teile.push(`${gs.length} Gruppen ${titel}${spanne}`);
  }
  return teile.join("; ");
}

function dokuHTML(q) {
  const g = GRUNDLAGE[q.grundlage];
  const arten = intervallArten(q);
  const zeilen = [];
  if (g) zeilen.push(["Art", `<b>${esc(g.name)}.</b> ${esc(g.text)}`]);
  if (q.methode) zeilen.push(["Verfahren", esc(satz(q.methode))]);
  if (q.stichprobe) zeilen.push(["Stichprobe", esc(satz(q.stichprobe))]);
  zeilen.push(["Bezugsgruppen", gruppenText(q) + "."]);
  if (q.prozentrang && PROZENTRANG[q.prozentrang]) zeilen.push(["Prozentrang", esc(PROZENTRANG[q.prozentrang]) + "."]);
  zeilen.push(["Intervall", arten.length
    ? arten.map((a) => `<b>${esc(intervallName(a.id))}</b> (${esc(INTERVALL[a.id]?.kurz ?? "")}): ${esc(satz(a.erklaerung ?? INTERVALL[a.id]?.text))}`).join("<br>")
    : "Keines. Die Tabelle nennt Punktwerte; die Messungenauigkeit des Fragebogens ist darin nicht abgebildet."]);
  if (q.fundstelle) zeilen.push(["Fundstelle", esc(satz(q.fundstelle))]);
  if (q.hinweis) zeilen.push(["Hinweis", esc(satz(q.hinweis))]);
  if (q.zitation) zeilen.push(["Quelle", mitLinks(q.zitation)]);
  if (q.erzeugt_mit) zeilen.push(["Berechnet mit", mitLinks(q.erzeugt_mit)]);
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
        <span><b>${esc(q.titel)}</b> <span class="pr-leise">${esc(q.kurz)}</span><br>
        <span class="pr-leise">${aus ? `Noch nicht verfügbar. ${esc(q.grund)}` : esc(kurzinfo(q))}</span></span></label>
      <details class="nr-doku"><summary>Was steckt dahinter?</summary>${dokuHTML(q)}</details>
    </div>`;
  }).join("");
}

function intervallHTML() {
  const arten = intervallArten(quelle());
  if (arten.length < 2) return "";
  return `<fieldset class="pr-gruppe pr-breit nr-intervallwahl"><legend>Intervall</legend>
    ${radios("intervall", arten.map((a) => [a.id, `${esc(intervallName(a.id))}:`, esc(INTERVALL[a.id]?.kurz ?? "")]), zustand.intervall)}
    <p class="pr-hilfe">Die Normgrundlage liefert mehrere Intervalle. Welches passt, hängt von der Frage ab: Wie genau ist der Wert dieser Person gemessen (individuell), wie genau ist die Norm selbst (normbezogen), oder beides (integriert)?</p>
  </fieldset>`;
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
    ? "Die Normtabelle unterscheidet nur Frauen und Männer. Für Personen, die sich keinem der beiden Geschlechter zuordnen, die Gesamtstichprobe als Bezugsgruppe wählen."
    : "Die Normtabelle unterscheidet nur Frauen und Männer.";
  return `
    <label class="pr-feld"${mitAlter ? "" : " hidden"}>Alter der Person in Jahren
      <input type="number" name="alter" min="0" max="120" step="1" inputmode="numeric" value="${esc(zustand.alter)}" aria-describedby="nr-f-alter">
      <span class="pr-fehler" id="nr-f-alter" aria-live="polite"></span>
    </label>
    <fieldset class="pr-gruppe"${mitGeschlecht ? "" : " hidden"}><legend>Geschlecht der Person</legend>
      ${radios("geschlecht", [["w", "weiblich"], ["m", "männlich"]], zustand.geschlecht)}
      <span class="pr-fehler" id="nr-f-geschlecht" aria-live="polite"></span>
      <p class="pr-hilfe">${geschlechtHilfe}</p>
    </fieldset>`;
}

function formularHTML() {
  return `
  <form class="pr-form" novalidate>
    <section class="pr-karte" aria-labelledby="nr-s1">
      <h2 id="nr-s1" class="pr-schritt"><span aria-hidden="true">1</span> Einstellungen</h2>
      <div class="pr-beispiel-zeile">
        <button type="button" class="btn btn-outline-secondary btn-sm" data-aktion="beispiel">Beispielwerte eintragen</button>
        <span class="pr-leise">Eine erfundene Person, um den Rechner auszuprobieren.</span>
      </div>
      <fieldset class="pr-gruppe pr-breit"><legend>Normgrundlage</legend>
        <div class="nr-grundlagen">${grundlagenHTML()}</div>
      </fieldset>
      <div class="nr-intervall-ort">${intervallHTML()}</div>
      <div class="pr-spalten">
        ${plan ? `<fieldset class="pr-gruppe"><legend>Eingabe</legend>${radios("modus", [
          ["gesamt", def.rohwert.art === "mittelwert" ? "Gesamtwert (Mittel- oder Summenwert)" : "Gesamtwert (Summenwert)"],
          ["items", "Itemantworten vom Bogen übertragen"]], zustand.modus)}</fieldset>` : ""}
        <fieldset class="pr-gruppe"><legend>Bezugsgruppe der Normwerte</legend><div class="nr-bezug">${bezugHTML()}</div></fieldset>
      </div>
      <div class="pr-person"${zustand.art === "gesamt" ? " hidden" : ""}>${personHTML()}</div>
    </section>
    <section class="pr-karte" aria-labelledby="nr-s2">
      <h2 id="nr-s2" class="pr-schritt"><span aria-hidden="true">2</span> Eingabe</h2>
      <div id="nr-eingabe"></div>
    </section>
    <div class="pr-aktionen">
      <button type="submit" class="btn btn-primary pr-knopf">Auswerten</button>
      <span class="pr-status" role="status" aria-live="polite"></span>
    </div>
  </form>
  <section id="nr-ergebnis" class="pr-ergebnis" hidden tabindex="-1" aria-labelledby="nr-ergebnis-titel"></section>`;
}

function gesamtHTML() {
  const r = def.rohwert;
  const { summeMin, summeMax } = summenbereich(r);
  const modusWahl = r.art === "mittelwert"
    ? `<fieldset class="pr-gruppe pr-zeile"><legend>Eingabe als</legend>${radios("wertModus", [["mittelwert", "Mittelwert"], ["summe", "Summenwert"]], zustand.wertModus)}</fieldset>`
    : "";
  const bereichText = zustand.wertModus === "mittelwert"
    ? `${fmt(r.item_min, r.dezimalen)} bis ${fmt(r.item_max, r.dezimalen)}`
    : `${summeMin} bis ${summeMax}`;
  const beschriftung = zustand.wertModus === "mittelwert" ? `${esc(r.bezeichnung)} (Mittelwert)` : r.art === "mittelwert" ? "Summe der Itemantworten" : esc(r.bezeichnung);
  return `${modusWahl}
    <label class="pr-feld nr-gesamtfeld">${beschriftung}
      <input type="text" name="wert" inputmode="decimal" autocomplete="off" value="${esc(zustand.wert)}" aria-describedby="nr-wert-hilfe nr-f-wert">
      <span class="pr-hilfe" id="nr-wert-hilfe">${esc(r.erklaerung)}; möglich sind ${bereichText}.</span>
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
        return `<label class="pr-item"><span>${nr}${it.umgepolt ? "<sup>u</sup>" : ""}</span><input type="text" inputmode="numeric" maxlength="1" autocomplete="off" data-nr="${nr}" value="${esc(a[nr] ?? "")}" aria-label="Item ${nr}${it.umgepolt ? ", wird umgepolt" : ""}"></label>`;
      }).join("");
      const kopf = teil.length > 1 ? `${teil[0]}–${teil[teil.length - 1]}` : `${teil[0]}`;
      raster += `<div class="pr-itemzeile"><span class="pr-itemzeile-kopf">${kopf}</span>${felder}</div>`;
    }
    const titel = plan.bloecke.length > 1
      ? `<p class="nr-blocktitel">Items ${nummern[0]} bis ${nummern[nummern.length - 1]}: Eingabe ${b.werte[0]} bis ${b.werte[1]}${b.punkte ? ` (Punkte ${b.punkte.join("-")})` : ""}</p>` : "";
    return `<div class="nr-block" data-block="${i}">${titel}<div class="pr-itemraster">${raster}</div></div>`;
  }).join("");
  const umgepolt = plan.items.some((it) => it.umgepolt) ? " <sup>u</sup> markiert Items, die der Rechner umpolt." : "";
  return `
    <p class="pr-hilfe">${esc(ie.hinweis)}${umgepolt} Nach jeder Ziffer springt die Eingabe zum nächsten Item; mit den Pfeiltasten wechseln Sie zwischen den Feldern.</p>
    <details class="pr-schnell"><summary>Schnelleingabe: alle Antworten als Ziffernfolge einfügen</summary>
      <p class="pr-hilfe">Ziffern in der Reihenfolge der Items (${plan.items.length} Stück), Leerzeichen und Kommas werden ignoriert. Fehlende Antworten als Punkt oder Bindestrich.</p>
      <textarea rows="3" class="pr-schnellfeld" aria-label="Antworten als Ziffernfolge"></textarea>
      <button type="button" class="btn btn-outline-secondary btn-sm" data-aktion="schnell">Übernehmen</button>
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
  wurzel.querySelector(".nr-intervall-ort").innerHTML = intervallHTML();
  wurzel.querySelector(".nr-bezug").innerHTML = bezugHTML();
  const person = wurzel.querySelector(".pr-person");
  person.innerHTML = personHTML();
  person.hidden = zustand.art === "gesamt";
}

function zaehleItems() {
  const n = plan.items.length;
  const anzahl = plan.items.filter((it) => String(zustand.antworten[it.nr] ?? "").trim() !== "").length;
  const z = wurzel.querySelector(".pr-zaehler");
  if (z) z.textContent = `${anzahl} von ${n} Items beantwortet`;
}

// --------------------------------------------------------------------------
// Ergebnis
// --------------------------------------------------------------------------

// T-Skala von 20 bis 80 mit den Bereichen ab 60, 65 und 70. Punkt für einen
// Tabellenwert, Balken für ein Intervall oder einen Bereich.
function tSkala(wert, von = null, bis = null) {
  const x = (t) => 20 + (Math.min(Math.max(t, 20), 80) - 20) * 10;
  const balken = zahl(von) && zahl(bis)
    ? `<line x1="${x(von)}" x2="${x(bis)}" y1="40" y2="40" class="nr-skala-intervall" stroke-width="${zahl(wert) ? 8 : 12}" stroke-linecap="round"/>`
    : "";
  const punkt = zahl(wert)
    ? `<circle cx="${x(wert)}" cy="40" r="8" fill="currentColor" class="nr-skala-punkt" stroke-width="2"/>`
    : "";
  const striche = [20, 30, 40, 50, 60, 70, 80].map((t) =>
    `<line x1="${x(t)}" x2="${x(t)}" y1="64" y2="70" stroke="currentColor"/><text x="${x(t)}" y="86" text-anchor="middle">${t}</text>`).join("");
  const beschreibung = zahl(wert)
    ? `T-Wert ${fmt(wert, 1)}${zahl(von) ? `, Intervall ${fmt(von, 1)} bis ${fmt(bis, 1)}` : ""}`
    : zahl(von) ? `Bereich von T ${fmt(von, 1)} bis ${fmt(bis, 1)}` : "";
  return `<svg class="nr-skala" viewBox="0 0 640 96" role="img" aria-label="Lage auf der T-Skala von 20 bis 80: ${beschreibung}" xmlns="http://www.w3.org/2000/svg">
    <rect x="420" y="16" width="50" height="48" fill="#fdf0d5"/><rect x="470" y="16" width="50" height="48" fill="#f8c9a0"/>
    <rect x="520" y="16" width="100" height="48" fill="#f28e7a" fill-opacity="0.85"/>
    <g class="nr-skala-band"><text x="445" y="11" text-anchor="middle">leicht</text><text x="495" y="11" text-anchor="middle">mäßig</text><text x="570" y="11" text-anchor="middle">stark erhöht</text></g>
    <line x1="320" x2="320" y1="16" y2="64" stroke="currentColor" stroke-opacity="0.6" stroke-dasharray="4 4"/>
    ${balken}${punkt}<line x1="20" x2="620" y1="64" y2="64" stroke="currentColor"/><g class="nr-skala-text">${striche}</g></svg>`;
}

function badge(t, stellen) {
  const b = bereich(zahl(t) ? Number(t.toFixed(stellen)) : t);
  return b ? `<span class="nr-band nr-band-${b}">${BEREICH[b]}</span>` : "";
}

function kennwertHTML(e) {
  const q = e.quelle;
  const r = e.ergebnis;
  const st = q.dezimalen_kennwert ?? 0;
  const dz = def.rohwert.dezimalen;
  if (q.kennwert === "PR") {
    if (r.status === "genau") {
      return r.von === r.bis
        ? `<p class="nr-wert">Prozentrang ${r.von}</p>`
        : `<p class="nr-wert">Prozentrang ${r.von} bis ${r.bis}</p><p class="pr-klein">Mehrere Prozentränge der Tabelle haben denselben Skalenwert.</p>`;
    }
    if (r.status === "zwischen") return `<p class="nr-wert">Prozentrang zwischen ${r.von} und ${r.bis}</p><p class="pr-klein">Der Wert liegt zwischen zwei Zeilen der Tabelle, die in Schritten von fünf Prozenträngen geführt ist.</p>`;
    if (r.status === "ueber") return `<p class="nr-wert">Prozentrang über ${r.grenze}</p>`;
    if (r.status === "unter") return `<p class="nr-wert">Prozentrang unter ${r.grenze}</p>`;
    return `<p>Für diese Gruppe enthält die Tabelle keine Werte.</p>`;
  }
  if (r.status === "genau") {
    const iv = r.intervall;
    const ivText = iv
      ? `<p class="nr-intervall">${iv.niveau}-%-Intervall${intervallArten(q).length > 1 ? ` (${esc(intervallName(iv.typ))})` : ""}: T&nbsp;${fmt(iv.unten, st)} bis ${fmt(iv.oben, st)}</p>` : "";
    const pr = zahl(r.prozentrang) ? `<p class="nr-intervall">Prozentrang ${fmt(r.prozentrang, 0)}</p>` : "";
    return `<p class="nr-wert">T&nbsp;=&nbsp;${fmt(r.wert, st)} ${badge(r.wert, st)}</p>${ivText}${pr}${tSkala(r.wert, iv?.unten, iv?.oben)}`;
  }
  if (r.status === "zwischen") {
    return `<p class="nr-wert">T&nbsp;zwischen ${fmt(r.unten.wert, st)} und ${fmt(r.oben.wert, st)}</p>
      <p class="pr-klein">Der Rohwert ${fmt(e.roh, dz)} kommt in der Tabelle nicht vor. Die benachbarten Zeilen sind ${fmt(r.unten.roh, dz)} (T&nbsp;${fmt(r.unten.wert, st)}) und ${fmt(r.oben.roh, dz)} (T&nbsp;${fmt(r.oben.wert, st)}).</p>${tSkala(null, r.unten.wert, r.oben.wert)}`;
  }
  if (r.status === "ueber") {
    return `<p class="nr-wert">T&nbsp;≥&nbsp;${fmt(r.grenze.wert, st)} ${badge(r.grenze.wert, st)}</p>
      <p class="pr-klein">Der Rohwert liegt über dem höchsten Wert, den die Tabelle für diese Gruppe nennt (${fmt(r.grenze.roh, dz)}).</p>${tSkala(null, r.grenze.wert, 80)}`;
  }
  if (r.status === "unter") {
    return `<p class="nr-wert">T&nbsp;≤&nbsp;${fmt(r.grenze.wert, st)}</p>
      <p class="pr-klein">Der Rohwert liegt unter dem niedrigsten Wert der Tabelle (${fmt(r.grenze.roh, dz)}).</p>${tSkala(null, 20, r.grenze.wert)}`;
  }
  return `<p>Für diese Gruppe enthält die Tabelle keine Werte.</p>`;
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
  let text = fmt(e.roh, dz);
  if (r.art === "mittelwert" && zahl(summe)) {
    text += ` (Summe ${fmt(summe)} ÷ ${r.items} = ${fmt(summe / r.items, 4)}`;
    text += ras && Math.abs(ras.roh - e.roh) > 1e-9 ? `; in der Umrechnungstabelle als ${fmt(ras.roh, dz)} geführt)` : ")";
  } else if (ras && r.art === "mittelwert" && Math.abs(ras.roh - e.roh) > 1e-9) {
    text += ` (in der Umrechnungstabelle als ${fmt(ras.roh, dz)} geführt)`;
  }
  return text;
}

function tabelleHTML(e) {
  const q = e.quelle;
  const r = e.ergebnis;
  const st = q.dezimalen_kennwert ?? 0;
  const iv = r.intervall;
  const spalteKennwert = q.kennwert === "PR" ? "Prozentrang" : "T-Wert";
  const einordnung = q.kennwert !== "PR" && r.status === "genau" ? (BEREICH[bereich(Number(r.wert.toFixed(st)))] ?? "–") : "–";
  const spalteIntervall = iv ? `${iv.niveau}-%-Intervall` : "Intervall";
  // data-titel beschriftet die Werte, wenn die Tabelle auf schmalen Bildschirmen als Liste erscheint
  let zeilen = `<tr class="pr-gesamt"><th scope="row">${esc(def.rohwert.bezeichnung)}</th><td class="num" data-titel="Rohwert">${rohwertText(e)}</td>
    <td class="num" data-titel="${spalteKennwert}">${normwertZelle(e)}</td><td class="num" data-titel="${spalteIntervall}">${iv ? `${fmt(iv.unten, st)}–${fmt(iv.oben, st)}` : "–"}</td><td data-titel="Einordnung">${einordnung}</td></tr>`;
  for (const s of e.items?.subskalen ?? []) {
    const bereichText = s.art === "mittelwert" ? `${fmt(s.min, s.dezimalen)} bis ${fmt(s.max, s.dezimalen)}` : `${fmt(s.min)} bis ${fmt(s.max)}`;
    zeilen += `<tr><th scope="row">${esc(s.name)} <span class="pr-leise">(${s.items.length} Items, ${s.art === "mittelwert" ? "Mittelwert" : "Summe"} ${bereichText})</span></th>
      <td class="num" data-titel="Rohwert">${fmt(s.roh, s.dezimalen)}</td><td colspan="3" class="pr-leise">keine Normen</td></tr>`;
  }
  return `<div class="pr-tabelle-rahmen" tabindex="0" role="region" aria-label="Ergebnistabelle"><table class="pr-tabelle nr-werte"><thead><tr><th scope="col">Skala</th><th scope="col" class="num">Rohwert</th>
    <th scope="col" class="num">${spalteKennwert}</th><th scope="col" class="num">${spalteIntervall}</th><th scope="col">Einordnung</th></tr></thead>
    <tbody>${zeilen}</tbody></table></div>`;
}

function hinweiseHTML(e) {
  const q = e.quelle;
  const r = def.rohwert;
  const h = [];
  if (e.ergebnis.extrapoliert) h.push("Der Rohwert liegt in einem sehr seltenen Bereich, in dem die Normen über die beobachteten Werte hinaus fortgeschrieben sind. Der Normwert ist dort besonders unsicher.");
  if (e.raster && r.art === "mittelwert" && zustand.modus === "gesamt" && zustand.wertModus === "mittelwert" && Math.abs(e.raster.moeglich - e.exakt) > 0.0051) {
    h.push(`Der eingegebene Mittelwert ist bei ${r.items} vollständig beantworteten Items nicht möglich. Verwendet wird der nächste mögliche Wert.`);
  }
  return h.map((t) => `<div class="pr-hinweis">${esc(t)}</div>`).join("");
}

function fussnotenHTML(e) {
  const q = e.quelle;
  const iv = e.ergebnis.intervall;
  const arten = intervallArten(q);
  const teile = [];
  if (iv) {
    const a = arten.find((x) => x.id === iv.typ);
    teile.push(satz(a?.erklaerung ?? INTERVALL[iv.typ]?.text));
  } else if (q.kennwert !== "PR" && e.ergebnis.status === "genau" && !arten.length) {
    teile.push("Die Tabelle nennt Punktwerte ohne Intervall; die Messungenauigkeit des Fragebogens ist darin nicht abgebildet.");
  }
  if (q.kennwert !== "PR") teile.push("Einordnung nach den üblichen Orientierungswerten: ab T 60 leicht, ab T 65 mäßig, ab T 70 stark erhöht.");
  if (e.items?.subskalen?.length) teile.push("Für die Subskalen gibt es keine Normen; angegeben sind ihre Rohwerte.");
  return `<p class="pr-klein">${teile.map(esc).join(" ")}</p>`;
}

function ergebnisHTML(e) {
  const q = e.quelle;
  const datum = new Date().toLocaleDateString("de-DE", { year: "numeric", month: "long", day: "numeric" });
  const eingabe = e.items ? `Itemantworten (${e.items.beantwortet} von ${e.items.n} Items)` : "Gesamtwert";
  const fundstelle = e.gruppe.fundstelle ?? q.fundstelle;
  const nText = zahl(e.gruppe.n) ? ` (n&nbsp;=&nbsp;${fmt(e.gruppe.n)})` : zahl(e.gruppe.n_eff) ? ` (effektives n&nbsp;=&nbsp;${fmt(e.gruppe.n_eff)})` : "";
  const arten = intervallArten(q);
  return `<div class="pr-ergebnis-kopf">
      <div>${zustand.beispiel ? '<p class="pr-beispiel-marke">Beispieldaten einer erfundenen Person</p>' : ""}
        <h2 id="nr-ergebnis-titel">Ergebnis: ${esc(def.instrument)}</h2>
        <p class="pr-meta">Eingabe: ${eingabe}<br>
          Normgrundlage: ${esc(q.titel)}, ${esc(q.kurz)}${fundstelle ? `, ${esc(fundstelle)}` : ""}<br>
          Bezugsgruppe: ${esc(e.gruppe.name)}${nText}${arten.length > 1 && e.ergebnis.intervall ? `<br>Intervall: ${esc(intervallName(e.ergebnis.intervall.typ))} (${esc(INTERVALL[e.ergebnis.intervall.typ]?.kurz ?? "")})` : ""}<br>
          Ausgewertet am ${datum}.</p></div>
      <label class="pr-chiffre">Chiffre oder Notiz für den Ausdruck <input type="text" maxlength="60" autocomplete="off"></label>
    </div>
    <div class="nr-kennwert">${kennwertHTML(e)}</div>
    ${hinweiseHTML(e)}
    <h3>Werte</h3>
    ${tabelleHTML(e)}
    ${fussnotenHTML(e)}
    <details class="nr-doku nr-doku-ergebnis"><summary>Normgrundlage: Was steckt dahinter?</summary>${dokuHTML(q)}</details>
    <details class="nr-doku nr-doku-ergebnis"><summary>So lesen Sie das Ergebnis</summary>
      <div class="nr-lesehilfe">
        <p>Der <b>T-Wert</b> beschreibt, wie der Rohwert im Vergleich zur Bezugsgruppe liegt: T&nbsp;50 entspricht dem Durchschnitt, zehn T-Punkte einer Standardabweichung. Ab T&nbsp;60 gilt ein Wert üblicherweise als leicht, ab T&nbsp;65 als mäßig und ab T&nbsp;70 als stark erhöht.</p>
        <p>Der <b>Prozentrang</b> gibt an, welcher Anteil der Bezugsgruppe einen niedrigeren oder gleichen Wert hat.</p>
        <p>Ein <b>Intervall</b> zeigt, wie genau ein Wert ist. Wo eine Normgrundlage keines liefert, ist der Wert trotzdem nur eine Schätzung. Kurze Fragebögen messen ungenauer als lange.</p>
        <p>Normwerte unterstützen die fachkundige Interpretation. Sie stellen keine Diagnose.</p>
      </div>
    </details>
    <div class="pr-quelle">
      <p><b>Normen:</b> ${mitLinks(q.zitation)}</p>
      <p><b>Auswertung:</b> Open Norms, Normrechner ${esc(def.instrument)}, Version ${esc(KERN_VERSION)} (opennorms.org). Berechnet im Browser; die Eingaben wurden nicht übertragen oder gespeichert.</p>
    </div>
    <div class="pr-aktionen pr-nicht-drucken">
      <button type="button" class="btn btn-primary" data-aktion="drucken">Drucken oder als PDF speichern</button>
      <button type="button" class="btn btn-outline-secondary" data-aktion="neu">Neue Auswertung</button>
    </div>`;
}

// --------------------------------------------------------------------------
// Auswerten
// --------------------------------------------------------------------------

function setzeFehler(id, text, feld) {
  const el = wurzel.querySelector("#" + id);
  if (el) el.textContent = text || "";
  if (feld && text) feld.classList.add("pr-ungueltig");
}

function rechne({ scrollen = true } = {}) {
  const status = wurzel.querySelector(".pr-status");
  wurzel.querySelectorAll(".pr-form .pr-fehler").forEach((el) => { el.textContent = ""; });
  wurzel.querySelectorAll(".pr-ungueltig").forEach((el) => el.classList.remove("pr-ungueltig"));
  const alter = leseZahl(zustand.alter);
  const eingabe = {
    quelle: zustand.quelle,
    intervall: zustand.intervall,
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
    if (f.wert) setzeFehler("nr-f-wert", f.wert === "leer" ? "Bitte einen Wert eingeben." : f.wert, wurzel.querySelector('[name="wert"]'));
    if (f.items) {
      setzeFehler("nr-f-items", f.items === "leer" ? "Bitte die Antworten eintragen." : f.items);
      for (const nr of e.items?.ungueltig ?? []) wurzel.querySelector(`[data-nr="${nr}"]`)?.classList.add("pr-ungueltig");
      if (e.items && e.items.fehlend.length && e.items.fehlend.length < e.items.n) {
        for (const nr of e.items.fehlend) wurzel.querySelector(`[data-nr="${nr}"]`)?.classList.add("pr-ungueltig");
      }
    }
    if (f.gruppe) {
      if (f.gruppe === "geschlecht") setzeFehler("nr-f-geschlecht", "Bitte auswählen.");
      else if (f.gruppe === "alter") setzeFehler("nr-f-alter", "Bitte das Alter in Jahren eingeben.", wurzel.querySelector('[name="alter"]'));
      else setzeFehler("nr-f-alter", f.gruppe, wurzel.querySelector('[name="alter"]'));
    }
    if (f.quelle) status.textContent = f.quelle;
    else status.textContent = "Bitte die markierten Angaben prüfen.";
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
    wurzel.querySelector(".pr-status").textContent = "Eingaben geändert: bitte erneut auswerten.";
  }
}

function ladeBeispiel() {
  const q = verfuegbar()[0];
  const art = ["geschlecht_alter", "alter", "geschlecht", "gesamt"].find((a) => q.bezugsgruppen.includes(a));
  Object.assign(zustand, {
    quelle: q.id, intervall: intervallArten(q)[0]?.id ?? null, art, geschlecht: "w", alter: "34",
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
    const t = ev.target;
    if (t.name === "quelle") {
      zustand.quelle = t.value;
      const arten = intervallArten(quelle());
      if (!arten.some((a) => a.id === zustand.intervall)) zustand.intervall = quelle().intervall_standard ?? arten[0]?.id ?? null;
      zeigeEinstellungen();
      ergebnisVeraltet();
    } else if (t.name === "intervall") { zustand.intervall = t.value; ergebnisVeraltet(); }
    else if (t.name === "modus") { zustand.modus = t.value; zeigeEingabe(); ergebnisVeraltet(); }
    else if (t.name === "wertModus") { zustand.wertModus = t.value; zeigeEingabe(); ergebnisVeraltet(); }
    else if (t.name === "art") { zustand.art = t.value; zeigeEinstellungen(); ergebnisVeraltet(); }
    else if (t.name === "geschlecht") { zustand.geschlecht = t.value; ergebnisVeraltet(); }
  });

  wurzel.addEventListener("input", (ev) => {
    const t = ev.target;
    if (t.name === "alter") { zustand.alter = t.value; ergebnisVeraltet(); return; }
    if (t.name === "wert") { zustand.wert = t.value; t.classList.remove("pr-ungueltig"); ergebnisVeraltet(); return; }
    if (t.dataset.nr) {
      const v = t.value.trim();
      zustand.antworten[Number(t.dataset.nr)] = v;
      t.classList.remove("pr-ungueltig");
      zaehleItems();
      ergebnisVeraltet();
      if (v !== "") {
        const felder = [...wurzel.querySelectorAll("[data-nr]")];
        const naechstes = felder[felder.indexOf(t) + 1];
        if (naechstes) { naechstes.focus(); naechstes.select(); }
      }
    }
  });

  wurzel.addEventListener("keydown", (ev) => {
    const t = ev.target;
    if (!t.dataset || !t.dataset.nr) return;
    const felder = [...wurzel.querySelectorAll("[data-nr]")];
    const i = felder.indexOf(t);
    const geh = (k) => { const el = felder[k]; if (el) { ev.preventDefault(); el.focus(); el.select(); } };
    if (ev.key === "Backspace" && t.value === "") geh(i - 1);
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
    if (!antwort.ok) throw new Error(`Normdaten konnten nicht geladen werden (${antwort.status})`);
    def = await antwort.json();
  } catch (e) {
    wurzel.innerHTML = `<p class="pr-hinweis">Der Rechner konnte nicht geladen werden (${esc(e.message)}). Bitte die Seite über einen Webserver öffnen, nicht als Datei.</p>`;
    return;
  }
  plan = itemPlan(def);
  const q = verfuegbar()[0];
  if (!q) {
    wurzel.innerHTML = `<div class="pr-karte"><p>Für dieses Instrument ist noch keine Normgrundlage verfügbar.</p>${grundlagenHTML()}</div>`;
    return;
  }
  zustand.quelle = q.id;
  zustand.intervall = q.intervall_standard ?? intervallArten(q)[0]?.id ?? null;
  zustand.art = q.bezugsgruppen[0];
  zustand.wertModus = def.rohwert.art === "mittelwert" ? "mittelwert" : "summe";
  wurzel.innerHTML = formularHTML();
  zeigeEingabe();
  binde();
  wurzel.dataset.kern = KERN_VERSION;
  wurzel.dataset.bereit = "1";
}

start();
