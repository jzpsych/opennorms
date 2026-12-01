// pid5-calculator.js – Oberfläche des PID-5-Normwertrechners.
// Bindet sich an <div id="pid5-rechner"> und rechnet vollständig im Browser.
// Aufbau wie die übrigen Normrechner (norm-calculator.js): Einstellungen mit
// Normgrundlage, Eingabe, dann der Ergebnisbogen mit Profil, Tabellen und
// aufklappbaren Erläuterungen. Die Ergebnistexte stehen in
// data/pid5/texts_<sprache>.json, die übrigen Texte laufen über t() (i18n.js).

import { auswerten, KERN_VERSION } from "./pid5-core.js";
import { ladeDefinition, ladeTexte, ladeManifest, ladeZellnormen, ladeAltersnormen } from "./pid5-load.js";
import { profilDomaenen, profilFacetten } from "./pid5-chart.js";
import { t, aktuelleSprache, gebietsschema } from "./i18n.js";

const wurzel = document.getElementById("pid5-rechner");
const UEBERSICHT = new URL("../norm-values.html", import.meta.url).href;

const VERSIONEN = [
  ["full", "PID-5", t("{n} Items", { n: 220 })],
  ["sf", "PID-5-SF", t("{n} Items", { n: 100 })],
  ["bfplus_m", "PID5BF+M", t("{n} Items", { n: 36 })],
  ["bf", "PID-5-BF", t("{n} Items", { n: 25 })],
];
const DOMAENEN_REIHENFOLGE = ["negative_affectivity", "detachment", "antagonism", "disinhibition", "psychoticism", "anankastia"];

const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const zahl = (x) => typeof x === "number" && Number.isFinite(x);
const fmt = (x, stellen = 1) => (zahl(x) ? x.toLocaleString(gebietsschema(), { minimumFractionDigits: stellen, maximumFractionDigits: stellen }) : "–");
// Prozentrang (Anteil 0 bis 1) für die Anzeige, wie in den übrigen Normrechnern
const fmtProzentrang = (p) => {
  if (!zahl(p)) return "–";
  const v = Math.round(100 * p);
  if (v >= 100) return "&gt;&nbsp;99";
  if (v <= 0) return "&lt;&nbsp;1";
  return String(v);
};
const ersetze = (vorlage, werte) => Object.entries(werte).reduce((s, [k, v]) => s.split(`{${k}}`).join(v), vorlage);
const uebersichtLink = () => `<a href="${UEBERSICHT}">${t("Normwerte und Intervalle")}</a>`;
const archivLink = () => `<a href="${esc(manifest.archiv)}">${esc(manifest.archiv)}</a>`;
// Antwortkodierung 0 bis 3 (Standard) oder 1 bis 4
const kodierungText = (k) => (k === 1 ? t("{von} bis {bis}", { von: 1, bis: 4 }) : t("{von} bis {bis}", { von: 0, bis: 3 }));

// Erfundene Beispielperson zum Ausprobieren (PID-5, Summenwerte, Kodierung 0 bis 3)
const BEISPIEL = {
  version: "full", modus: "summen", kodierung: 0, rahmen: "cell", geschlecht: "f", alter: "34",
  summen: {
    emo_lability: 14, anxiousness: 20, separation_insec: 11, hostility: 12, perseveration: 12, submissiveness: 6,
    withdrawal: 14, anhedonia: 12, intimacy_avoid: 5, restricted_aff: 5, depressivity: 20, suspiciousness: 9,
    manipulativeness: 2, deceitfulness: 5, grandiosity: 3, callousness: 4, attention_seek: 6,
    irresponsibility: 4, impulsivity: 6, distractibility: 14, risk_taking: 14, rigid_perfect: 15,
    unusual_beliefs: 5, eccentricity: 12, percept_dysreg: 6,
  },
};

// In der Vorschau (data-vorschau="1") gibt es weder Druckdialog noch Downloads.
const VORSCHAU = wurzel?.dataset.vorschau === "1";

let def, texte, manifest;
const zustand = {
  version: "full", modus: "summen", kodierung: 0, rahmen: "overall", alter: "", geschlecht: "",
  vollstaendig: true, summen: {}, fehlend: {}, antworten: {}, beispiel: false,
};

// --------------------------------------------------------------------------
// Hilfen zum Instrument
// --------------------------------------------------------------------------

const inst = () => def.instrumente[zustand.version];
const bez = () => def.bezeichnungen[aktuelleSprache()] ?? def.bezeichnungen.de;

function eingabeSkalen() {
  // Skalen der Summeneingabe in Anzeigereihenfolge, mit Domänen-Zwischenüberschriften
  const i = inst();
  if (i.facetten_berichten) {
    return Object.entries(def.facetten_anzeige).map(([d, facetten]) => ({
      kopf: bez().domaenen[d],
      skalen: facetten.map((f) => ({ name: f, label: bez().facetten[f], n: i.facetten[f].length, primaer: i.domaenen[d].includes(f) })),
    }));
  }
  const domaenen = DOMAENEN_REIHENFOLGE.filter((d) => i.domaenen[d]);
  return [{
    kopf: null,
    skalen: domaenen.map((d) => {
      const komp = i.domaenen[d];
      const n = typeof komp[0] === "number" ? komp.length : komp.reduce((a, f) => a + i.facetten[f].length, 0);
      return { name: d, label: bez().domaenen[d], n, primaer: false };
    }),
  }];
}

const ablage = (art) => {
  if (!zustand[art][zustand.version]) zustand[art][zustand.version] = {};
  return zustand[art][zustand.version];
};

// --------------------------------------------------------------------------
// Formular
// --------------------------------------------------------------------------

function radios(name, optionen, aktuell) {
  return optionen.map(([wert, text, zusatz]) =>
    `<label class="pr-wahl"><input type="radio" name="${name}" value="${esc(wert)}"${String(aktuell) === String(wert) ? " checked" : ""}>` +
    ` <span>${text}${zusatz ? ` <span class="pr-leise">${zusatz}</span>` : ""}</span></label>`).join("");
}

// Beschreibung der Normgrundlage (texte.normgrundlage) als Liste wie in den übrigen Rechnern
function dokuHTML() {
  const zeilen = [...texte.normgrundlage.doku];
  zeilen.push([t("Quelle"), t("{quelle} Normtabellen: {link} ({lizenz}).", { quelle: esc(manifest.quelle), link: archivLink(), lizenz: esc(manifest.lizenz) })]);
  zeilen.push([t("Überblick"), t("Alle Arten von Punktwerten und Intervallen: {link}", { link: uebersichtLink() })]);
  return `<dl class="nr-doku-liste">${zeilen.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("")}</dl>`;
}

function grundlageHTML() {
  const g = texte.normgrundlage;
  return `<div class="nr-grundlage">
      <label class="pr-wahl"><input type="radio" name="quelle" value="preprint_v2" checked>
        <span><b>${esc(g.titel)}</b> <span class="pr-leise">${esc(g.kurz)}</span><br>
        <span class="pr-leise">${esc(g.kurzinfo)}</span></span></label>
      <details class="nr-doku"><summary>${t("Was steckt dahinter?")}</summary>${dokuHTML()}</details>
    </div>`;
}

function formularHTML() {
  const fr = texte.frame_choices;
  const gc = texte.gender_choices;
  return `
  <form class="pr-form" novalidate>
    <section class="pr-karte" aria-labelledby="pr-s1">
      <h2 id="pr-s1" class="pr-schritt"><span aria-hidden="true">1</span> ${t("Einstellungen")}</h2>
      <div class="pr-beispiel-zeile">
        <button type="button" class="btn btn-outline-secondary btn-sm" data-aktion="beispiel">${t("Beispielwerte eintragen")}</button>
        <span class="pr-leise">${t("Eine erfundene Person, um den Rechner auszuprobieren.")}</span>
      </div>
      <fieldset class="pr-gruppe pr-breit"><legend>${t("Normgrundlage")}</legend>
        <div class="nr-grundlagen">${grundlageHTML()}</div>
        <p class="pr-hilfe">${t("Was die Arten von Normwerten und Intervallen unterscheidet, steht unter {link}.", { link: uebersichtLink() })}</p>
      </fieldset>
      <div class="pr-spalten">
        <fieldset class="pr-gruppe"><legend>${t("Instrument")}</legend>${radios("version", VERSIONEN, zustand.version)}</fieldset>
        <fieldset class="pr-gruppe"><legend>${t("Eingabe")}</legend>${radios("modus", [
          ["summen", t("Summenwerte der Skalen")], ["items", t("Itemantworten vom Bogen übertragen")]], zustand.modus)}</fieldset>
        <fieldset class="pr-gruppe"><legend>${t("Kodierung der Antworten")}</legend>${radios("kodierung", [
          ["0", kodierungText(0), t("(Standard des PID-5)")], ["1", kodierungText(1)]], zustand.kodierung)}</fieldset>
      </div>
      <fieldset class="pr-gruppe pr-breit"><legend>${t("Bezugsgruppe der Normwerte")}</legend>
        ${radios("rahmen", [["overall", fr.overall], ["cell", fr.cell], ["age", fr.age]], zustand.rahmen)}
        <p class="pr-hilfe">${texte.frame_help}</p>
      </fieldset>
      <div class="pr-person"${zustand.rahmen === "overall" ? " hidden" : ""}>
        <label class="pr-feld">${t("Alter der Person in Jahren")}
          <input type="number" name="alter" min="18" max="110" step="1" inputmode="numeric" value="${esc(zustand.alter)}" aria-describedby="pr-f-alter">
          <span class="pr-fehler" id="pr-f-alter" aria-live="polite"></span>
        </label>
        <fieldset class="pr-gruppe"><legend>${t("Geschlecht der Person")}</legend>
          ${radios("geschlecht", [["f", gc.f], ["m", gc.m], ["d", gc.d]], zustand.geschlecht)}
          <span class="pr-fehler" id="pr-f-geschlecht" aria-live="polite"></span>
          <p class="pr-hilfe">${texte.gender_help}</p>
        </fieldset>
      </div>
    </section>
    <section class="pr-karte" aria-labelledby="pr-s2">
      <h2 id="pr-s2" class="pr-schritt"><span aria-hidden="true">2</span> ${t("Eingabe")}</h2>
      <div id="pr-eingabe"></div>
    </section>
    <div class="pr-aktionen">
      <button type="submit" class="btn btn-primary pr-knopf">${t("Auswerten")}</button>
      <span class="pr-status" role="status" aria-live="polite"></span>
    </div>
  </form>
  <section id="pr-ergebnis" class="pr-ergebnis" hidden tabindex="-1" aria-labelledby="pr-ergebnis-titel"></section>`;
}

function summenHTML() {
  const s = ablage("summen");
  const m = ablage("fehlend");
  const anleitung = inst().facetten_berichten ? t("Summenwerte der Facetten eintragen.") : t("Summenwerte der Domänen eintragen.");
  let zeilen = "";
  for (const g of eingabeSkalen()) {
    if (g.kopf) zeilen += `<tr class="pr-kopfzeile"><th colspan="4" scope="colgroup">${esc(g.kopf)}</th></tr>`;
    for (const sk of g.skalen) {
      zeilen += `<tr${sk.primaer ? ' class="pr-primaer"' : ""}>
        <th scope="row">${esc(sk.label)}</th>
        <td class="num">${sk.n}</td>
        <td class="num"><input type="number" min="0" step="1" inputmode="numeric" data-summe="${sk.name}" value="${esc(s[sk.name] ?? "")}" aria-label="${esc(t("{skala}: Summenwert", { skala: sk.label }))}" aria-describedby="pr-f-${sk.name}"></td>
        <td class="num pr-fehlspalte"><input type="number" min="0" max="${sk.n}" step="1" inputmode="numeric" data-fehlend="${sk.name}" value="${esc(m[sk.name] ?? "")}" placeholder="0" aria-label="${esc(t("{skala}: nicht beantwortete Items", { skala: sk.label }))}"></td>
      </tr><tr class="pr-fehlerzeile"><td colspan="4"><span class="pr-fehler" id="pr-f-${sk.name}" aria-live="polite"></span></td></tr>`;
    }
  }
  return `
    <p class="pr-hilfe">${anleitung}</p>
    <div class="pr-hilfe">${texte.scores_instruction}</div>
    <fieldset class="pr-gruppe pr-zeile"><legend>${t("Wurden alle Items des Fragebogens beantwortet?")}</legend>
      ${radios("vollstaendig", [["ja", t("Ja")], ["nein", t("Nein, einzelne Items fehlen")]], zustand.vollstaendig ? "ja" : "nein")}
    </fieldset>
    <div class="pr-eingabe-rahmen"><table class="pr-eingabetabelle${zustand.vollstaendig ? " pr-ohne-fehlend" : ""}">
      <thead><tr><th scope="col">${t("Skala")}</th><th scope="col" class="num">${t("Items")}</th><th scope="col" class="num">${t("Summenwert")}</th>
      <th scope="col" class="num pr-fehlspalte">${t("nicht beantwortet")}</th></tr></thead>
      <tbody>${zeilen}</tbody>
    </table></div>`;
}

function itemsHTML() {
  const a = ablage("antworten");
  const n = inst().items;
  const erlaubt = kodierungText(zustand.kodierung);
  let raster = "";
  for (let start = 1; start <= n; start += 10) {
    const ende = Math.min(n, start + 9);
    let felder = "";
    for (let p = start; p <= ende; p++) {
      felder += `<label class="pr-item"><span>${p}</span><input type="text" inputmode="numeric" maxlength="1" autocomplete="off" data-pos="${p}" value="${esc(a[p] ?? "")}" aria-label="${t("Item {nr}", { nr: p })}"></label>`;
    }
    raster += `<div class="pr-itemzeile"><span class="pr-itemzeile-kopf">${start}–${ende}</span>${felder}</div>`;
  }
  return `
    <p class="pr-hilfe">${t("Antworten in der Reihenfolge des Papierbogens eintragen ({erlaubt}). Nicht beantwortete Items bleiben leer.", { erlaubt })}
    ${t("Nach jeder Ziffer springt die Eingabe zum nächsten Item. Umgepolte Items so eintragen, wie sie angekreuzt wurden; die Umpolung übernimmt der Rechner.")}</p>
    <details class="pr-schnell"><summary>${t("Schnelleingabe: alle Antworten als Ziffernfolge einfügen")}</summary>
      <p class="pr-hilfe">${t("Ziffern nacheinander, Leerzeichen und Kommas werden ignoriert. Fehlende Antworten als Punkt oder Bindestrich.")}</p>
      <textarea rows="3" class="pr-schnellfeld" aria-label="${t("Antworten als Ziffernfolge")}"></textarea>
      <button type="button" class="btn btn-outline-secondary btn-sm" data-aktion="schnell">${t("Übernehmen")}</button>
    </details>
    <div class="pr-itemraster">${raster}</div>
    <p class="pr-zaehler" aria-live="polite"></p>
    <span class="pr-fehler" id="pr-f-items" aria-live="polite"></span>`;
}

function zeigeEingabe() {
  const ziel = wurzel.querySelector("#pr-eingabe");
  ziel.innerHTML = zustand.modus === "items" ? itemsHTML() : summenHTML();
  if (zustand.modus === "items") zaehleItems();
}

function zaehleItems() {
  const a = ablage("antworten");
  const n = inst().items;
  const anzahl = Object.values(a).filter((v) => v !== "" && v !== undefined).length;
  const z = wurzel.querySelector(".pr-zaehler");
  if (z) z.textContent = t("{anzahl} von {n} Items beantwortet", { anzahl, n });
}

// --------------------------------------------------------------------------
// Prüfen der Eingaben
// --------------------------------------------------------------------------

function setzeFehler(id, text) {
  const el = wurzel.querySelector("#" + id);
  if (el) el.textContent = text || "";
  return !text;
}

function pruefe() {
  let ok = true;
  wurzel.querySelectorAll(".pr-fehler").forEach((e) => { e.textContent = ""; });
  wurzel.querySelectorAll(".pr-ungueltig").forEach((e) => e.classList.remove("pr-ungueltig"));

  if (zustand.rahmen !== "overall") {
    const a = Number(zustand.alter);
    if (zustand.alter === "" || !Number.isInteger(a) || a < 18 || a > 110) {
      ok = setzeFehler("pr-f-alter", t("Bitte ein ganzzahliges Alter zwischen {min} und {max} Jahren eingeben.", { min: 18, max: 110 })) && ok;
    }
    if (!zustand.geschlecht) ok = setzeFehler("pr-f-geschlecht", t("Bitte auswählen.")) && ok;
  }

  if (zustand.modus === "summen") {
    const s = ablage("summen");
    const m = ablage("fehlend");
    const k = zustand.kodierung;
    for (const g of eingabeSkalen()) {
      for (const sk of g.skalen) {
        const fehlend = zustand.vollstaendig || m[sk.name] === "" || m[sk.name] === undefined ? 0 : Number(m[sk.name]);
        let text = "";
        if (!Number.isInteger(fehlend) || fehlend < 0 || fehlend > sk.n) {
          text = ersetze(texte.error_too_many_missing, { n: sk.n });
        } else if (s[sk.name] === "" || s[sk.name] === undefined) {
          text = fehlend === sk.n ? "" : t("Bitte den Summenwert eintragen.");
        } else {
          const wert = Number(s[sk.name]);
          const beantwortet = sk.n - fehlend;
          if (!Number.isInteger(wert) || wert < 0) text = t("Bitte eine ganze Zahl ab 0 eintragen.");
          else if (wert > (3 + k) * beantwortet) text = texte.error_sum_too_high;
          else if (k === 1 && wert < beantwortet) text = t("Bei der Kodierung 1 bis 4 ist der Summenwert mindestens so groß wie die Zahl der beantworteten Items.");
        }
        if (text) {
          ok = setzeFehler("pr-f-" + sk.name, text) && ok;
          wurzel.querySelector(`[data-summe="${sk.name}"]`)?.classList.add("pr-ungueltig");
        }
      }
    }
  } else {
    const a = ablage("antworten");
    const lo = zustand.kodierung === 1 ? 1 : 0;
    let falsch = 0;
    let beantwortet = 0;
    for (const [pos, v] of Object.entries(a)) {
      if (v === "" || v === undefined) continue;
      const w = Number(v);
      if (!Number.isInteger(w) || w < lo || w > lo + 3) {
        falsch++;
        wurzel.querySelector(`[data-pos="${pos}"]`)?.classList.add("pr-ungueltig");
      } else beantwortet++;
    }
    if (falsch) ok = setzeFehler("pr-f-items", t("{anzahl} Eingabe(n) außerhalb des Bereichs {von} bis {bis} (rot markiert).", { anzahl: falsch, von: lo, bis: lo + 3 })) && ok;
    else if (!beantwortet) ok = setzeFehler("pr-f-items", t("Bitte mindestens eine Antwort eintragen.")) && ok;
  }
  return ok;
}

// --------------------------------------------------------------------------
// Ergebnis
// --------------------------------------------------------------------------

function rahmenText(fr) {
  const R = texte.results;
  if (fr.frame === "overall") return R.frame_overall;
  if (fr.frame === "cell") return ersetze(R.frame_cell, { gender: R.gender_labels[fr.gender], age_group: R.age_group_labels[fr.age_group] });
  return ersetze(R.frame_age, { gender: R.gender_labels[fr.gender], age: fr.age });
}

function markierungen(z) {
  const R = texte.results;
  let f = "";
  if (z.flag_missing) f += `<sup>${R.flag_missing}</sup>`;
  if (z.flag_extrap) f += `<sup>${R.flag_extrapolated}</sup>`;
  return f;
}

function tabelleHTML(zeilen, labels, { primaer = [], koepfe = {}, gesamt = false, titel = "" } = {}) {
  const R = texte.results;
  let html = `<div class="pr-tabelle-rahmen" tabindex="0" role="region" aria-label="${esc(titel)}"><table class="pr-tabelle"><thead><tr>
    <th scope="col">${R.col_scale}</th><th scope="col" class="num">${R.col_items}</th><th scope="col" class="num">${R.col_sum}</th>
    <th scope="col" class="num">${R.col_mean}</th><th scope="col" class="num">${R.col_T}</th><th scope="col" class="num">${R.col_pctl}</th>
    <th scope="col" class="num">${R.col_ci}</th></tr></thead><tbody>`;
  for (const z of zeilen) {
    if (koepfe[z.scale]) html += `<tr class="pr-kopfzeile"><th colspan="7" scope="colgroup">${esc(koepfe[z.scale])}</th></tr>`;
    const klasse = z.scale === "total" && gesamt ? "pr-gesamt" : primaer.includes(z.scale) ? "pr-primaer" : "";
    const ki = zahl(z.T_lo) && zahl(z.T_hi) ? `${fmt(z.T_lo)}–${fmt(z.T_hi)}` : "–";
    html += `<tr${klasse ? ` class="${klasse}"` : ""}><th scope="row">${esc(labels[z.scale])}</th>
      <td class="num">${z.n_answered}/${z.n_items}</td><td class="num">${fmt(z.sum, 0)}</td><td class="num">${fmt(z.raw, 2)}</td>
      <td class="num"><b>${fmt(z.T)}</b>${markierungen(z)}</td><td class="num">${fmtProzentrang(z.pctl)}</td><td class="num">${ki}</td></tr>`;
  }
  return html + "</tbody></table></div>";
}

function hoheItemsHTML(erg) {
  const R = texte.results;
  const i = inst();
  const intern = Object.entries(erg.x || {}).filter(([, v]) => v === 3).map(([k]) => Number(k));
  let html = `<h3>${R.high_items_heading}</h3>`;
  if (!intern.length) return html + `<p>${R.high_items_none}</p>`;
  const position = new Map(i.bogen_reihenfolge.map((k, p) => [k, p + 1]));
  const skala = (k) => {
    if (i.facetten) {
      const f = Object.keys(i.facetten).find((f) => i.facetten[f].includes(k));
      if (f) return bez().facetten[f] || f;
    }
    const d = Object.keys(i.domaenen).find((d) => typeof i.domaenen[d][0] === "number" && i.domaenen[d].includes(k));
    return d ? bez().domaenen[d] : "";
  };
  const zeilen = intern.map((k) => ({ pos: position.get(k), k })).sort((a, b) => a.pos - b.pos)
    .map(({ pos, k }) => `<tr><td class="num">${pos}</td><td>${esc(skala(k))}${i.umgepolt.includes(k) ? ` <span class="pr-leise">(${R.reversed_marker})</span>` : ""}</td></tr>`).join("");
  return html + `<p>${R.high_items_text} ${t("Die Itemtexte stehen im Fragebogen.")}</p>
    <div class="pr-tabelle-rahmen" tabindex="0" role="region" aria-label="${esc(R.high_items_heading)}"><table class="pr-tabelle pr-schmal"><thead><tr><th scope="col" class="num">${t("Nr. im Bogen")}</th>
    <th scope="col">${R.col_item_facet}</th></tr></thead><tbody>${zeilen}</tbody></table></div>`;
}

function ergebnisHTML(erg) {
  const R = texte.results;
  const i = inst();
  const name = bez().instrumente[zustand.version];
  const frText = rahmenText(erg.rahmen);
  const datum = new Date().toLocaleDateString(gebietsschema(), { year: "numeric", month: "long", day: "numeric" });
  const domLabels = { ...bez().domaenen, total: bez().gesamt };

  const g = texte.normgrundlage;
  const beantwortet = Object.values(ablage("antworten")).filter((v) => v !== "" && v !== undefined).length;
  const eingabe = zustand.modus === "items" ? t("{modus} ({beantwortet} von {n} Items)", { modus: R.mode_items, beantwortet, n: i.items }) : R.mode_scores;
  const bandTexte = [R.severity_labels.mild, R.severity_labels.moderate, R.severity_labels.severe];
  const zeilenD = [...erg.domaenen, erg.gesamt];

  let html = `<div class="pr-ergebnis-kopf">
    <div>${zustand.beispiel ? `<p class="pr-beispiel-marke">${t("Beispieldaten einer erfundenen Person")}</p>` : ""}
      <h2 id="pr-ergebnis-titel">${R.heading}: ${esc(name)}</h2>
      <p class="pr-meta">${t("Eingabe: {eingabe}, Kodierung {kodierung}", { eingabe, kodierung: kodierungText(zustand.kodierung) })}<br>
        ${t("Normgrundlage: {norm}", { norm: `${esc(g.titel)}, ${esc(g.kurz)}` })}<br>
        ${t("Bezugsgruppe: {gruppe}", { gruppe: esc(frText) })}<br>
        ${t("Ausgewertet am {datum}.", { datum })}</p></div>
    <label class="pr-chiffre">${t("Chiffre oder Notiz für den Ausdruck")} <input type="text" maxlength="60" autocomplete="off"></label>
  </div>`;
  for (const h of erg.rahmen.hinweise) html += `<div class="pr-hinweis">${R[h]}</div>`;

  // Das Domänenprofil steht vorn, wie der Kennwert in den übrigen Rechnern
  html += `<figure class="pr-abbildung nr-kennwert"><h3>${R.fig_domains_heading}</h3>` +
    profilDomaenen(zeilenD, zeilenD.map((z) => domLabels[z.scale]), bandTexte, name, frText) +
    `<figcaption class="pr-klein">${R.fig_caption_domains}</figcaption></figure>`;

  html += `<h3>${R.table_domains_heading}</h3>` + tabelleHTML(zeilenD, domLabels, { gesamt: true, titel: R.table_domains_heading });
  html += `<p class="pr-klein">${texte.total.footnote}</p>`;
  let fehlend = zeilenD.some((z) => z.flag_missing);
  let extrap = zeilenD.some((z) => z.flag_extrap);

  if (erg.facetten) {
    const ordnung = Object.values(def.facetten_anzeige).flat();
    const koepfe = {};
    for (const [d, f] of Object.entries(def.facetten_anzeige)) koepfe[f[0]] = bez().domaenen[d];
    const primaer = Object.values(def.facetten_anzeige).length ? Object.keys(def.facetten_anzeige).flatMap((d) => i.domaenen[d]) : [];
    const ft = ordnung.map((f) => erg.facetten.find((z) => z.scale === f));
    html += `<h3>${R.table_facets_heading}</h3>` + tabelleHTML(ft, bez().facetten, { primaer, koepfe, titel: R.table_facets_heading });
    html += `<p class="pr-klein">${R.footnote_facets_primary}</p>`;
    fehlend = fehlend || ft.some((z) => z.flag_missing);
    extrap = extrap || ft.some((z) => z.flag_extrap);
  } else if (zustand.version === "bfplus_m") {
    html += `<p class="pr-klein">${R.footnote_bfm}</p>`;
  }
  html += `<p class="pr-klein">${R.footnote_pctl}</p>`;
  if (fehlend) html += `<p class="pr-klein">${R.footnote_missing}</p>`;
  if (extrap) html += `<p class="pr-klein">${R.footnote_extrapolated}</p>`;
  const naeherung = erg.rahmen.frame === "age" && [...zeilenD, ...(erg.facetten || [])].some((z) => z.approx);
  if (naeherung) html += `<p class="pr-klein">${R.footnote_age_interval}</p>`;

  if (erg.facetten) {
    const gruppen = Object.entries(def.facetten_anzeige).map(([d, facetten]) => ({
      titel: bez().domaenen[d],
      zeilen: facetten.map((f) => {
        const z = erg.facetten.find((r) => r.scale === f);
        return { label: bez().facetten[f], primaer: i.domaenen[d].includes(f), T: z.T, T_lo: z.T_lo, T_hi: z.T_hi, flag_missing: z.flag_missing };
      }),
    }));
    html += `<figure class="pr-abbildung"><h3>${R.fig_facets_heading}</h3>` + profilFacetten(gruppen, name, frText) +
      `<figcaption class="pr-klein">${R.fig_caption_facets}</figcaption></figure>`;
  }

  if (zustand.modus === "items") html += hoheItemsHTML(erg);

  html += `<details class="nr-doku nr-doku-ergebnis"><summary>${t("Normgrundlage: Was steckt dahinter?")}</summary>${dokuHTML()}</details>`;
  html += `<details class="nr-doku nr-doku-ergebnis"><summary>${R.how_to_read_heading}</summary><div class="nr-lesehilfe">${R.how_to_read}
    <p>${t("Was die Arten von Punktwerten und Intervallen unterscheidet, erklärt die Seite {link}.", { link: uebersichtLink() })}</p></div></details>`;
  html += `<div class="pr-quelle"><p><b>${t("Normen:")}</b> ${t("{quelle} Normtabellen: {link} ({lizenz}), Stand der Normdateien {datum}.", {
    quelle: esc(manifest.quelle), link: archivLink(), lizenz: esc(manifest.lizenz), datum: esc(manifest.erzeugt) })}</p>
    <p><b>${t("Auswertung:")}</b> ${t("Open Norms, Normrechner {instrument}, Version {version} (opennorms.org). Berechnet im Browser; die Eingaben wurden nicht übertragen oder gespeichert.", {
    instrument: "PID-5", version: esc(KERN_VERSION) })}
    ${t("Die Ergebnisse ersetzen keine klinische Beurteilung.")}</p></div>`;
  html += VORSCHAU
    ? `<div class="pr-aktionen pr-nicht-drucken">
        <button type="button" class="btn btn-outline-secondary" data-aktion="neu">${t("Neue Auswertung")}</button>
        <span class="pr-leise">${t("Drucken, Speichern als PDF und CSV-Export sind in dieser Vorschau abgeschaltet; auf opennorms.org stehen sie hier.")}</span></div>`
    : `<div class="pr-aktionen pr-nicht-drucken">
        <button type="button" class="btn btn-primary" data-aktion="drucken">${t("Drucken oder als PDF speichern")}</button>
        <button type="button" class="btn btn-outline-secondary" data-aktion="csv">${t("Tabelle als CSV speichern")}</button>
        <button type="button" class="btn btn-outline-secondary" data-aktion="neu">${t("Neue Auswertung")}</button></div>`;
  return html;
}

function csvAus(erg) {
  const labels = { ...bez().domaenen, ...bez().facetten, total: bez().gesamt };
  // Deutsch: Semikolon und Dezimalkomma; Englisch: Komma und Dezimalpunkt
  const deutsch = aktuelleSprache() === "de";
  const trenner = deutsch ? ";" : ",";
  const z = (x, s = 1) => (zahl(x) ? (deutsch ? x.toFixed(s).replace(".", ",") : x.toFixed(s)) : "");
  const kopf = [t("Ebene"), t("Skala"), t("Items beantwortet"), t("Items gesamt"), t("Summe"), t("Mittelwert"), t("T-Wert"),
    t("Intervall unten"), t("Intervall oben"), t("Prozentrang"), t("weniger als 80 % beantwortet"), t("extrapoliert")];
  const ebene = { domain: t("Domäne"), facet: t("Facette"), total: t("Gesamt") };
  const ja = t("ja");
  const nein = t("nein");
  const zeilen = [...erg.domaenen, erg.gesamt, ...(erg.facetten || [])].map((r) => [
    ebene[r.level], labels[r.scale], r.n_answered, r.n_items, z(r.sum, 0), z(r.raw, 4), z(r.T), z(r.T_lo), z(r.T_hi),
    z(zahl(r.pctl) ? r.pctl * 100 : null, 1), r.flag_missing ? ja : nein, r.flag_extrap ? ja : nein]);
  const meta = [
    ["# " + t("{instrument}; Bezugsgruppe: {gruppe}; Kodierung {kodierung}", {
      instrument: bez().instrumente[zustand.version], gruppe: rahmenText(erg.rahmen), kodierung: kodierungText(zustand.kodierung) })],
    ["# " + t("Normen: {quelle} ({lizenz}); Rechner {version}", { quelle: manifest.quelle, lizenz: manifest.lizenz, version: KERN_VERSION })]];
  const feld = (v) => {
    const s = String(v);
    return s.includes(trenner) || /["\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return "\ufeff" + [...meta, kopf, ...zeilen].map((r) => r.map(feld).join(trenner)).join("\r\n");
}

let letztesErgebnis = null;

async function rechne({ scrollen = true } = {}) {
  const status = wurzel.querySelector(".pr-status");
  if (!pruefe()) {
    status.textContent = t("Bitte die markierten Angaben prüfen.");
    wurzel.querySelector(".pr-ungueltig, .pr-fehler:not(:empty)")?.scrollIntoView({ behavior: "smooth", block: "center" });
    return;
  }
  status.textContent = t("Normtabellen werden geladen …");
  try {
    const mitAlter = zustand.rahmen === "age" && ["f", "m"].includes(zustand.geschlecht);
    const [zellen, alter] = await Promise.all([ladeZellnormen(zustand.version), mitAlter ? ladeAltersnormen(zustand.version) : null]);
    const eingabe = {
      version: zustand.version, modus: zustand.modus, kodierung: zustand.kodierung, rahmen: zustand.rahmen,
      geschlecht: zustand.rahmen === "overall" ? "" : zustand.geschlecht,
      alter: zustand.rahmen === "overall" || zustand.alter === "" ? null : Number(zustand.alter),
    };
    if (zustand.modus === "items") {
      eingabe.antworten = ablage("antworten");
    } else {
      eingabe.summen = ablage("summen");
      eingabe.fehlend = zustand.vollstaendig ? {} : ablage("fehlend");
    }
    letztesErgebnis = auswerten(def, eingabe, { zellen, alter });
    const ziel = wurzel.querySelector("#pr-ergebnis");
    ziel.innerHTML = ergebnisHTML(letztesErgebnis);
    ziel.hidden = false;
    status.textContent = "";
    if (scrollen) {
      ziel.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
      ziel.focus({ preventScroll: true });
    }
  } catch (e) {
    status.textContent = texte.results.load_error + " (" + e.message + ")";
  }
}

function ladeBeispiel() {
  Object.assign(zustand, {
    version: BEISPIEL.version, modus: BEISPIEL.modus, kodierung: BEISPIEL.kodierung, rahmen: BEISPIEL.rahmen,
    geschlecht: BEISPIEL.geschlecht, alter: BEISPIEL.alter, vollstaendig: true,
  });
  zustand.summen[BEISPIEL.version] = Object.fromEntries(Object.entries(BEISPIEL.summen).map(([k, v]) => [k, String(v)]));
  zustand.fehlend[BEISPIEL.version] = {};
  wurzel.innerHTML = formularHTML();
  zeigeEingabe();
  zustand.beispiel = true;
}

// --------------------------------------------------------------------------
// Ereignisse
// --------------------------------------------------------------------------

function ergebnisVeraltet() {
  zustand.beispiel = false;
  const ziel = wurzel.querySelector("#pr-ergebnis");
  if (ziel && !ziel.hidden) {
    ziel.hidden = true;
    wurzel.querySelector(".pr-status").textContent = t("Eingaben geändert: bitte erneut auswerten.");
  }
}

function binde() {
  wurzel.addEventListener("change", (ev) => {
    const el = ev.target;
    if (el.name === "version") { zustand.version = el.value; zeigeEingabe(); ergebnisVeraltet(); }
    else if (el.name === "modus") { zustand.modus = el.value; zeigeEingabe(); ergebnisVeraltet(); }
    else if (el.name === "kodierung") { zustand.kodierung = Number(el.value); if (zustand.modus === "items") zeigeEingabe(); ergebnisVeraltet(); }
    else if (el.name === "rahmen") {
      zustand.rahmen = el.value;
      wurzel.querySelector(".pr-person").hidden = el.value === "overall";
      ergebnisVeraltet();
    } else if (el.name === "geschlecht") { zustand.geschlecht = el.value; ergebnisVeraltet(); }
    else if (el.name === "vollstaendig") {
      zustand.vollstaendig = el.value === "ja";
      wurzel.querySelector(".pr-eingabetabelle").classList.toggle("pr-ohne-fehlend", zustand.vollstaendig);
      ergebnisVeraltet();
    }
  });

  wurzel.addEventListener("input", (ev) => {
    const el = ev.target;
    if (el.name === "alter") { zustand.alter = el.value; ergebnisVeraltet(); return; }
    if (el.dataset.summe) { ablage("summen")[el.dataset.summe] = el.value; ergebnisVeraltet(); return; }
    if (el.dataset.fehlend) { ablage("fehlend")[el.dataset.fehlend] = el.value; ergebnisVeraltet(); return; }
    if (el.dataset.pos) {
      const v = el.value.trim();
      ablage("antworten")[el.dataset.pos] = v;
      el.classList.remove("pr-ungueltig");
      zaehleItems();
      ergebnisVeraltet();
      if (v !== "") {
        const naechstes = wurzel.querySelector(`[data-pos="${Number(el.dataset.pos) + 1}"]`);
        if (naechstes) { naechstes.focus(); naechstes.select(); }
      }
    }
  });

  wurzel.addEventListener("keydown", (ev) => {
    const el = ev.target;
    if (!el.dataset || !el.dataset.pos) return;
    const pos = Number(el.dataset.pos);
    const geh = (p) => { const nachbar = wurzel.querySelector(`[data-pos="${p}"]`); if (nachbar) { ev.preventDefault(); nachbar.focus(); nachbar.select(); } };
    if (ev.key === "Backspace" && el.value === "") geh(pos - 1);
    else if (ev.key === "ArrowRight") geh(pos + 1);
    else if (ev.key === "ArrowLeft") geh(pos - 1);
    else if (ev.key === "ArrowDown") geh(pos + 10);
    else if (ev.key === "ArrowUp") geh(pos - 10);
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
      const a = ablage("antworten");
      const n = inst().items;
      for (let p = 1; p <= n; p++) {
        const c = text[p - 1];
        a[p] = c === undefined || c === "." || c === "-" ? "" : c;
      }
      zeigeEingabe();
      ergebnisVeraltet();
    } else if (aktion === "drucken") {
      window.print();
    } else if (aktion === "csv" && letztesErgebnis) {
      const blob = new Blob([csvAus(letztesErgebnis)], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `pid5-normwerte-${zustand.version}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } else if (aktion === "neu") {
      zustand.beispiel = false;
      zustand.summen[zustand.version] = {};
      zustand.fehlend[zustand.version] = {};
      zustand.antworten[zustand.version] = {};
      zeigeEingabe();
      const ziel = wurzel.querySelector("#pr-ergebnis");
      ziel.hidden = true;
      ziel.innerHTML = "";
      wurzel.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  });

  // Im Ausdruck die aufgeklappten Erläuterungen zeigen
  let geoeffnet = [];
  window.addEventListener("beforeprint", () => {
    geoeffnet = [...wurzel.querySelectorAll("#pr-ergebnis details:not([open])")];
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
    [def, texte, manifest] = await Promise.all([ladeDefinition(), ladeTexte(), ladeManifest()]);
  } catch (e) {
    wurzel.innerHTML = `<p class="pr-hinweis">${t("Der Rechner konnte nicht geladen werden ({meldung}).", { meldung: esc(e.message) })}</p>`;
    return;
  }
  wurzel.innerHTML = formularHTML();
  zeigeEingabe();
  binde();
  if (VORSCHAU) {
    ladeBeispiel();
    rechne({ scrollen: false });
  }
}

start();
