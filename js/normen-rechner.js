// normen-rechner.js – Normwerte auf den Instrumentenseiten.
// Bindet sich an jedes <div class="normen-rechner" data-instrument="..."> und
// lädt daten/normen/<instrument>.json. Alles läuft im Browser; Eingaben
// verlassen das Gerät nicht.

import { auswerten, bereich, leseZahl, runde, summenbereich, KERN_VERSION } from "./normen-kern.js";

const BASIS = new URL("../daten/normen/", import.meta.url);

const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const zahl = (x) => typeof x === "number" && Number.isFinite(x);
const fmt = (x, stellen = 0) => (zahl(x) ? x.toLocaleString("de-DE", { minimumFractionDigits: stellen, maximumFractionDigits: stellen }) : "–");

const BEZUG = {
  gesamt: "Gesamtstichprobe",
  geschlecht: "nach Geschlecht",
  alter: "nach Alter",
  geschlecht_alter: "nach Geschlecht und Alter",
};
const BEREICH = { leicht: "leicht erhöht", maessig: "mäßig erhöht", stark: "stark erhöht" };
const satz = (s) => (s ? (/[.!?]$/.test(s) ? s : s + ".") : "");

let laufendeNummer = 0;

async function lade(id) {
  const antwort = await fetch(new URL(`${id}.json`, BASIS));
  if (!antwort.ok) throw new Error(`Normdaten konnten nicht geladen werden (${antwort.status}).`);
  return antwort.json();
}

// T-Skala von 20 bis 80 mit Markierung, wie auf der Startseite. Punkt für
// einen Tabellenwert, Balken für einen Bereich, beides für Wert mit Intervall.
function tSkala(wert, von = null, bis = null) {
  const x = (t) => 20 + (Math.min(Math.max(t, 20), 80) - 20) * 10;
  const balken = zahl(von) && zahl(bis)
    ? `<line x1="${x(von)}" x2="${x(bis)}" y1="34" y2="34" style="stroke: var(--pr-intervall-farbe, #1f4e79)" stroke-width="${zahl(wert) ? 4 : 8}" stroke-linecap="round"/>`
    : "";
  const punkt = zahl(wert)
    ? `<circle cx="${x(wert)}" cy="34" r="7" fill="currentColor" style="stroke: var(--bs-body-bg, #fff)" stroke-width="2"/>`
    : "";
  const marke = balken + punkt;
  const striche = [20, 30, 40, 50, 60, 70, 80].map((t) =>
    `<line x1="${x(t)}" x2="${x(t)}" y1="56" y2="61" stroke="currentColor"/><text x="${x(t)}" y="76" text-anchor="middle">${t}</text>`).join("");
  return `<svg class="nr-skala" viewBox="0 0 640 84" role="img" aria-label="Lage auf der T-Skala von 20 bis 80" xmlns="http://www.w3.org/2000/svg">
    <rect x="420" y="12" width="50" height="44" fill="#fdf0d5"/><rect x="470" y="12" width="50" height="44" fill="#f8c9a0"/>
    <rect x="520" y="12" width="100" height="44" fill="#f28e7a" fill-opacity="0.85"/>
    <line x1="320" x2="320" y1="12" y2="56" stroke="currentColor" stroke-opacity="0.6" stroke-dasharray="4 4"/>
    ${marke}<line x1="20" x2="620" y1="56" y2="56" stroke="currentColor"/><g class="nr-skala-text">${striche}</g></svg>`;
}

function ergebnisT(e, q) {
  const r = e.ergebnis;
  const st = q.dezimalen_kennwert ?? 0;
  if (r.status === "genau") {
    // Bereich nach dem angezeigten (gerundeten) Wert, damit Zahl und Einordnung zusammenpassen
    const b = bereich(runde(r.wert, st));
    const iv = r.intervall;
    const ivText = iv
      ? `<p class="nr-intervall">${iv.niveau}-%-Intervall: T&nbsp;${fmt(iv.unten, st)} bis ${fmt(iv.oben, st)}</p>` : "";
    return `<p class="nr-wert">T&nbsp;=&nbsp;${fmt(r.wert, st)}${b ? ` <span class="nr-band nr-band-${b}">${BEREICH[b]}</span>` : ""}</p>${ivText}${tSkala(r.wert, iv?.unten, iv?.oben)}`;
  }
  if (r.status === "zwischen") {
    return `<p class="nr-wert">T&nbsp;zwischen ${fmt(r.unten.wert, st)} und ${fmt(r.oben.wert, st)}</p>
      <p class="nr-klein">Der Rohwert ${fmt(e.roh, def(e).rohwert.dezimalen)} kommt in der Tabelle nicht vor. Die benachbarten Zeilen sind ${fmt(r.unten.roh, def(e).rohwert.dezimalen)} (T&nbsp;${fmt(r.unten.wert, st)}) und ${fmt(r.oben.roh, def(e).rohwert.dezimalen)} (T&nbsp;${fmt(r.oben.wert, st)}).</p>${tSkala(null, r.unten.wert, r.oben.wert)}`;
  }
  if (r.status === "ueber") {
    return `<p class="nr-wert">T&nbsp;≥&nbsp;${fmt(r.grenze.wert, st)}</p>
      <p class="nr-klein">Der Rohwert liegt über dem höchsten Wert, den die Tabelle für diese Gruppe nennt (${fmt(r.grenze.roh, def(e).rohwert.dezimalen)}).</p>${tSkala(null, r.grenze.wert, 80)}`;
  }
  if (r.status === "unter") {
    return `<p class="nr-wert">T&nbsp;≤&nbsp;${fmt(r.grenze.wert, st)}</p>
      <p class="nr-klein">Der Rohwert liegt unter dem niedrigsten Wert der Tabelle (${fmt(r.grenze.roh, def(e).rohwert.dezimalen)}).</p>${tSkala(null, 20, r.grenze.wert)}`;
  }
  return `<p>Für diese Gruppe enthält die Tabelle keine Werte.</p>`;
}

function ergebnisPR(e) {
  const r = e.ergebnis;
  if (r.status === "genau") {
    return r.von === r.bis
      ? `<p class="nr-wert">Prozentrang ${r.von}</p>`
      : `<p class="nr-wert">Prozentrang ${r.von} bis ${r.bis}</p><p class="nr-klein">Mehrere Prozentränge der Tabelle haben denselben Skalenwert.</p>`;
  }
  if (r.status === "zwischen") return `<p class="nr-wert">Prozentrang zwischen ${r.von} und ${r.bis}</p>`;
  if (r.status === "ueber") return `<p class="nr-wert">Prozentrang über ${r.grenze}</p>`;
  if (r.status === "unter") return `<p class="nr-wert">Prozentrang unter ${r.grenze}</p>`;
  return `<p>Für diese Gruppe enthält die Tabelle keine Werte.</p>`;
}

const def = (e) => e._def;

function baue(wurzel, d) {
  const nr = ++laufendeNummer;
  const verfuegbar = d.quellen.filter((q) => q.verfuegbar !== false);
  const zustand = {
    quelle: verfuegbar[0]?.id ?? null,
    modus: d.rohwert.art,
    wert: "",
    art: verfuegbar[0]?.bezugsgruppen[0] ?? "gesamt",
    geschlecht: "",
    alter: "",
  };

  const quellenListe = d.quellen.map((q) => {
    const aus = q.verfuegbar === false;
    const anker = (q.anker || []).map((a) => `T&nbsp;${a.T} entspricht ${fmt(a.roh, d.rohwert.dezimalen)}`).join(", ");
    return `<label class="nr-wahl${aus ? " nr-aus" : ""}">
      <input type="radio" name="nr-quelle-${nr}" value="${esc(q.id)}" ${aus ? "disabled" : ""}>
      <span><b>${esc(q.titel)}</b> <span class="nr-leise">${esc(q.kurz)}</span>
      ${aus ? `<br><span class="nr-leise">Noch nicht verfügbar. ${esc(q.grund)}${anker ? ` Laut Artikel: ${anker}.` : ""}</span>` : `<br><span class="nr-leise">${esc(q.stichprobe)}</span>`}</span>
    </label>`;
  }).join("");

  if (verfuegbar.length === 0) {
    wurzel.innerHTML = `<div class="nr-karte"><p class="nr-titel">Normgrundlagen</p>${quellenListe}</div>`;
    return;
  }

  const r = d.rohwert;
  const modusWahl = r.art === "mittelwert"
    ? `<div class="nr-zeile" role="radiogroup" aria-label="Eingabe als">
        <label class="nr-wahl"><input type="radio" name="nr-modus-${nr}" value="mittelwert"> Mittelwert</label>
        <label class="nr-wahl"><input type="radio" name="nr-modus-${nr}" value="summe"> Summenwert</label></div>`
    : "";

  wurzel.innerHTML = `
    <form class="nr-karte" novalidate>
      <fieldset class="nr-gruppe"><legend>Normgrundlage</legend>${quellenListe}</fieldset>
      <fieldset class="nr-gruppe"><legend>${esc(r.bezeichnung)}</legend>
        ${modusWahl}
        <label class="nr-feld"><span class="nr-leise nr-erklaerung"></span>
          <input type="text" inputmode="decimal" autocomplete="off" class="nr-wert-eingabe"></label>
        <span class="nr-fehler" data-fehler="wert" aria-live="polite"></span>
      </fieldset>
      <fieldset class="nr-gruppe"><legend>Bezugsgruppe</legend>
        <div class="nr-zeile nr-bezug"></div>
        <div class="nr-person">
          <label class="nr-feld nr-geschlecht">Geschlecht
            <select><option value="">bitte wählen</option><option value="w">weiblich</option><option value="m">männlich</option></select></label>
          <label class="nr-feld nr-alter">Alter in Jahren
            <input type="text" inputmode="numeric" autocomplete="off"></label>
        </div>
        <span class="nr-fehler" data-fehler="gruppe" aria-live="polite"></span>
      </fieldset>
    </form>
    <div class="nr-ergebnis" aria-live="polite"></div>`;

  const form = wurzel.querySelector("form");
  const ausgabe = wurzel.querySelector(".nr-ergebnis");
  const wertFeld = wurzel.querySelector(".nr-wert-eingabe");
  const bezugBox = wurzel.querySelector(".nr-bezug");
  const geschlechtFeld = wurzel.querySelector(".nr-geschlecht select");
  const alterFeld = wurzel.querySelector(".nr-alter input");
  const quelle = () => d.quellen.find((q) => q.id === zustand.quelle);

  function zeichneBezug() {
    const q = quelle();
    if (!q.bezugsgruppen.includes(zustand.art)) zustand.art = q.bezugsgruppen[0];
    bezugBox.innerHTML = q.bezugsgruppen.map((b) =>
      `<label class="nr-wahl"><input type="radio" name="nr-bezug-${nr}" value="${b}" ${b === zustand.art ? "checked" : ""}> ${BEZUG[b]}</label>`).join("");
    wurzel.querySelector(".nr-geschlecht").hidden = zustand.art === "gesamt" || zustand.art === "alter";
    wurzel.querySelector(".nr-alter").hidden = zustand.art !== "geschlecht_alter" && zustand.art !== "alter";
  }

  function zeichneEingabe() {
    const { summeMin, summeMax } = summenbereich(r);
    wurzel.querySelector(".nr-erklaerung").textContent = zustand.modus === "summe"
      ? (r.summe_max !== undefined ? `${r.erklaerung}; ${summeMin} bis ${summeMax}` : `Summe der ${r.items} Items (${summeMin} bis ${summeMax})`)
      : `${r.erklaerung}; zum Beispiel ${fmt((r.item_min + r.item_max) / 2, r.dezimalen)}`;
    wurzel.querySelectorAll(`input[name="nr-modus-${nr}"]`).forEach((el) => { el.checked = el.value === zustand.modus; });
  }

  function rechne() {
    wurzel.querySelectorAll(".nr-fehler").forEach((el) => { el.textContent = ""; });
    wertFeld.classList.remove("nr-ungueltig");
    const wert = leseZahl(zustand.wert);
    const alter = leseZahl(zustand.alter);
    const e = auswerten(d, {
      quelle: zustand.quelle, modus: zustand.modus, wert,
      wahl: { art: zustand.art, geschlecht: zustand.geschlecht, alter },
    });
    if (e.fehler) {
      const f = e.fehler;
      if (f.wert && f.wert !== "leer") {
        wurzel.querySelector('[data-fehler="wert"]').textContent = f.wert;
        wertFeld.classList.add("nr-ungueltig");
      }
      // Fehlende Angaben zur Person erst melden, wenn ein Rohwert eingegeben ist
      if (f.gruppe && !(f.wert === "leer" && (f.gruppe === "geschlecht" || f.gruppe === "alter"))) {
        const text = f.gruppe === "geschlecht" ? "Bitte das Geschlecht wählen."
          : f.gruppe === "alter" ? "Bitte das Alter eingeben." : f.gruppe;
        wurzel.querySelector('[data-fehler="gruppe"]').textContent = text;
      }
      ausgabe.innerHTML = "";
      return;
    }
    e._def = d;
    const q = e.quelle;
    const kern = q.kennwert === "PR" ? ergebnisPR(e) : ergebnisT(e, q);
    const ras = e.raster;
    const umrechnung = ras && r.art === "mittelwert" && (zustand.modus === "summe" || Math.abs(ras.roh - e.roh) > 1e-9)
      ? ` (Summe ${fmt(ras.summe)} ÷ ${r.items} = ${fmt(ras.moeglich, 4)}; in der Umrechnungstabelle als ${fmt(ras.roh, r.dezimalen)} aufgeführt)`
      : ras ? ""
      : zustand.modus === "summe" && r.art === "mittelwert"
        ? ` (Summe ${fmt(wert)} ÷ ${r.items} = ${fmt(e.exakt, 4)}, in der Tabelle gerundet auf ${fmt(e.roh, r.dezimalen)})` : "";
    const rasterHinweis = ras && r.art === "mittelwert" && zustand.modus === "mittelwert" && Math.abs(ras.moeglich - e.exakt) > 0.0051
      ? `<br><span class="nr-leise">Der eingegebene Mittelwert ist kein möglicher Wert bei ${r.items} vollständig beantworteten Items. Verwendet wird der nächste mögliche Wert.</span>` : "";
    const unsicherheit = e.ergebnis.intervall
      ? satz(q.intervall.erklaerung)
      : "Die Tabelle nennt Punktwerte ohne Intervall; die Messungenauigkeit des Instruments ist darin nicht abgebildet.";
    ausgabe.innerHTML = `
      <div class="nr-karte nr-ausgabe">
        <p class="nr-titel">Ergebnis</p>
        ${kern}
        <p class="nr-meta">${esc(r.bezeichnung)}: ${fmt(e.roh, r.dezimalen)}${umrechnung}${rasterHinweis}<br>
          Bezugsgruppe: ${esc(e.gruppe.name)}${e.gruppe.n ? ` (n&nbsp;=&nbsp;${fmt(e.gruppe.n)})` : ""}<br>
          Normgrundlage: ${esc(q.kurz)}, ${esc(e.gruppe.fundstelle ?? q.fundstelle)}</p>
        <p class="nr-klein">${esc(satz(q.methode))} ${esc(satz(q.hinweis))} ${esc(unsicherheit)}</p>
        <p class="nr-klein nr-zitat">${esc(q.zitation)}</p>
      </div>`;
  }

  // Ereignisse
  wurzel.querySelectorAll(`input[name="nr-quelle-${nr}"]`).forEach((el) => {
    el.checked = el.value === zustand.quelle;
    el.addEventListener("change", () => { zustand.quelle = el.value; zeichneBezug(); rechne(); });
  });
  wurzel.querySelectorAll(`input[name="nr-modus-${nr}"]`).forEach((el) =>
    el.addEventListener("change", () => { zustand.modus = el.value; zeichneEingabe(); rechne(); }));
  bezugBox.addEventListener("change", (ev) => { zustand.art = ev.target.value; zeichneBezug(); rechne(); });
  wertFeld.addEventListener("input", () => { zustand.wert = wertFeld.value; rechne(); });
  geschlechtFeld.addEventListener("change", () => { zustand.geschlecht = geschlechtFeld.value; rechne(); });
  alterFeld.addEventListener("input", () => { zustand.alter = alterFeld.value; rechne(); });
  form.addEventListener("submit", (ev) => ev.preventDefault());

  zeichneBezug();
  zeichneEingabe();
}

for (const wurzel of document.querySelectorAll(".normen-rechner[data-instrument]")) {
  lade(wurzel.dataset.instrument)
    .then((d) => baue(wurzel, d))
    .catch((err) => {
      wurzel.innerHTML = `<p class="nr-fehler">${esc(err.message)} Bitte die Seite über einen Webserver öffnen, nicht als Datei.</p>`;
    });
  wurzel.dataset.kern = KERN_VERSION;
}
