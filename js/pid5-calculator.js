// pid5-calculator.js – interface of the PID-5 norm calculator.
// Binds to <div id="pid5-calculator"> and calculates entirely in the browser.
// Built like the other norm calculators (norm-calculator.js): settings with
// the norms, entry, then the report with profile, tables, and expandable
// explanations. The result texts are in data/pid5/texts_<language>.json; the
// other texts go through t() (i18n.js).

import { evaluate, CORE_VERSION } from "./pid5-core.js";
import { loadDefinition, loadTexts, loadManifest, loadCellNorms, loadAgeNorms } from "./pid5-load.js";
import { domainProfile, facetProfile } from "./pid5-chart.js";
import { t, currentLanguage, locale } from "./i18n.js";

const root = document.getElementById("pid5-calculator");
const OVERVIEW = new URL("../norm-values.html", import.meta.url).href;

const VERSIONS = [
  ["full", "PID-5", t("{n} Items", { n: 220 })],
  ["sf", "PID-5-SF", t("{n} Items", { n: 100 })],
  ["bfplus_m", "PID5BF+M", t("{n} Items", { n: 36 })],
  ["bf", "PID-5-BF", t("{n} Items", { n: 25 })],
];
const DOMAIN_ORDER = ["negative_affectivity", "detachment", "antagonism", "disinhibition", "psychoticism", "anankastia"];

const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const isNumber = (x) => typeof x === "number" && Number.isFinite(x);
const fmt = (x, digits = 1) => (isNumber(x) ? x.toLocaleString(locale(), { minimumFractionDigits: digits, maximumFractionDigits: digits }) : "–");
// Percentile rank (proportion 0 to 1) for display, as in the other norm calculators
const fmtPercentile = (p) => {
  if (!isNumber(p)) return "–";
  const v = Math.round(100 * p);
  if (v >= 100) return "&gt;&nbsp;99";
  if (v <= 0) return "&lt;&nbsp;1";
  return String(v);
};
const fill = (template, values) => Object.entries(values).reduce((s, [k, v]) => s.split(`{${k}}`).join(v), template);
const overviewLink = () => `<a href="${OVERVIEW}">${t("Normwerte und Intervalle")}</a>`;
const archiveLink = () => `<a href="${esc(manifest.archive)}">${esc(manifest.archive)}</a>`;
// Response coding 0 to 3 (default) or 1 to 4
const codingText = (k) => (k === 1 ? t("{from} bis {to}", { from: 1, to: 4 }) : t("{from} bis {to}", { from: 0, to: 3 }));

// Fictitious example person for trying out (PID-5, sum scores, coding 0 to 3)
const EXAMPLE = {
  version: "full", mode: "sums", coding: 0, frame: "cell", gender: "f", age: "34",
  sums: {
    emo_lability: 14, anxiousness: 20, separation_insec: 11, hostility: 12, perseveration: 12, submissiveness: 6,
    withdrawal: 14, anhedonia: 12, intimacy_avoid: 5, restricted_aff: 5, depressivity: 20, suspiciousness: 9,
    manipulativeness: 2, deceitfulness: 5, grandiosity: 3, callousness: 4, attention_seek: 6,
    irresponsibility: 4, impulsivity: 6, distractibility: 14, risk_taking: 14, rigid_perfect: 15,
    unusual_beliefs: 5, eccentricity: 12, percept_dysreg: 6,
  },
};

// In the preview (data-preview="1") there is neither a print dialog nor downloads.
const PREVIEW = root?.dataset.preview === "1";

let def, texts, manifest;
const state = {
  version: "full", mode: "sums", coding: 0, frame: "overall", age: "", gender: "",
  complete: true, sums: {}, missing: {}, responses: {}, example: false,
};

// --------------------------------------------------------------------------
// Helpers for the instrument
// --------------------------------------------------------------------------

const instrument = () => def.instruments[state.version];
const labels = () => def.labels[currentLanguage()] ?? def.labels.de;

function entryScales() {
  // Scales of the sum entry in display order, with domain subheadings
  const i = instrument();
  if (i.report_facets) {
    return Object.entries(def.facet_display).map(([d, facets]) => ({
      head: labels().domains[d],
      scales: facets.map((f) => ({ name: f, label: labels().facets[f], n: i.facets[f].length, primary: i.domains[d].includes(f) })),
    }));
  }
  const domains = DOMAIN_ORDER.filter((d) => i.domains[d]);
  return [{
    head: null,
    scales: domains.map((d) => {
      const parts = i.domains[d];
      const n = typeof parts[0] === "number" ? parts.length : parts.reduce((a, f) => a + i.facets[f].length, 0);
      return { name: d, label: labels().domains[d], n, primary: false };
    }),
  }];
}

const store = (kind) => {
  if (!state[kind][state.version]) state[kind][state.version] = {};
  return state[kind][state.version];
};

// --------------------------------------------------------------------------
// Form
// --------------------------------------------------------------------------

function radios(name, options, current) {
  return options.map(([value, text, extra]) =>
    `<label class="calc-choice"><input type="radio" name="${name}" value="${esc(value)}"${String(current) === String(value) ? " checked" : ""}>` +
    ` <span>${text}${extra ? ` <span class="calc-muted">${extra}</span>` : ""}</span></label>`).join("");
}

// Description of the norms (texts.norms) as a list, as in the other calculators
function docHTML() {
  const rows = [...texts.norms.doc];
  rows.push([t("Quelle"), t("{source} Normtabellen: {link} ({license}).", { source: esc(manifest.source), link: archiveLink(), license: esc(manifest.license) })]);
  rows.push([t("Überblick"), t("Alle Arten von Punktwerten und Intervallen: {link}", { link: overviewLink() })]);
  return `<dl class="nc-doc-list">${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("")}</dl>`;
}

function sourceHTML() {
  const n = texts.norms;
  return `<div class="nc-source">
      <label class="calc-choice"><input type="radio" name="source" value="preprint_v2" checked>
        <span><b>${esc(n.title)}</b> <span class="calc-muted">${esc(n.short)}</span><br>
        <span class="calc-muted">${esc(n.summary)}</span></span></label>
      <details class="nc-doc"><summary>${t("Was steckt dahinter?")}</summary>${docHTML()}</details>
    </div>`;
}

function formHTML() {
  const fr = texts.frame_choices;
  const gc = texts.gender_choices;
  return `
  <form class="calc-form" novalidate>
    <section class="calc-card" aria-labelledby="calc-s1">
      <h2 id="calc-s1" class="calc-step"><span aria-hidden="true">1</span> ${t("Einstellungen")}</h2>
      <div class="calc-example-row">
        <button type="button" class="btn btn-outline-secondary btn-sm" data-action="example">${t("Beispielwerte eintragen")}</button>
        <span class="calc-muted">${t("Eine erfundene Person, um den Rechner auszuprobieren.")}</span>
      </div>
      <fieldset class="calc-group calc-wide"><legend>${t("Normgrundlage")}</legend>
        <div class="nc-sources">${sourceHTML()}</div>
        <p class="calc-help">${t("Was die Arten von Normwerten und Intervallen unterscheidet, steht unter {link}.", { link: overviewLink() })}</p>
      </fieldset>
      <div class="calc-columns">
        <fieldset class="calc-group"><legend>${t("Instrument")}</legend>${radios("version", VERSIONS, state.version)}</fieldset>
        <fieldset class="calc-group"><legend>${t("Eingabe")}</legend>${radios("mode", [
          ["sums", t("Summenwerte der Skalen")], ["items", t("Itemantworten vom Bogen übertragen")]], state.mode)}</fieldset>
        <fieldset class="calc-group"><legend>${t("Kodierung der Antworten")}</legend>${radios("coding", [
          ["0", codingText(0), t("(Standard des PID-5)")], ["1", codingText(1)]], state.coding)}</fieldset>
      </div>
      <fieldset class="calc-group calc-wide"><legend>${t("Bezugsgruppe der Normwerte")}</legend>
        ${radios("frame", [["overall", fr.overall], ["cell", fr.cell], ["age", fr.age]], state.frame)}
        <p class="calc-help">${texts.frame_help}</p>
      </fieldset>
      <div class="calc-person"${state.frame === "overall" ? " hidden" : ""}>
        <label class="calc-field">${t("Alter der Person in Jahren")}
          <input type="number" name="age" min="18" max="110" step="1" inputmode="numeric" value="${esc(state.age)}" aria-describedby="calc-f-age">
          <span class="calc-error" id="calc-f-age" aria-live="polite"></span>
        </label>
        <fieldset class="calc-group"><legend>${t("Geschlecht der Person")}</legend>
          ${radios("gender", [["f", gc.f], ["m", gc.m], ["d", gc.d]], state.gender)}
          <span class="calc-error" id="calc-f-gender" aria-live="polite"></span>
          <p class="calc-help">${texts.gender_help}</p>
        </fieldset>
      </div>
    </section>
    <section class="calc-card" aria-labelledby="calc-s2">
      <h2 id="calc-s2" class="calc-step"><span aria-hidden="true">2</span> ${t("Eingabe")}</h2>
      <div id="calc-input"></div>
    </section>
    <div class="calc-actions">
      <button type="submit" class="btn btn-primary calc-button">${t("Auswerten")}</button>
      <span class="calc-status" role="status" aria-live="polite"></span>
    </div>
  </form>
  <section id="calc-result" class="calc-result" hidden tabindex="-1" aria-labelledby="calc-result-title"></section>`;
}

function sumsHTML() {
  const s = store("sums");
  const m = store("missing");
  const instruction = instrument().report_facets ? t("Summenwerte der Facetten eintragen.") : t("Summenwerte der Domänen eintragen.");
  let rows = "";
  for (const g of entryScales()) {
    if (g.head) rows += `<tr class="calc-header-row"><th colspan="4" scope="colgroup">${esc(g.head)}</th></tr>`;
    for (const sc of g.scales) {
      rows += `<tr${sc.primary ? ' class="calc-primary"' : ""}>
        <th scope="row">${esc(sc.label)}</th>
        <td class="num">${sc.n}</td>
        <td class="num"><input type="number" min="0" step="1" inputmode="numeric" data-sum="${sc.name}" value="${esc(s[sc.name] ?? "")}" aria-label="${esc(t("{scale}: Summenwert", { scale: sc.label }))}" aria-describedby="calc-f-${sc.name}"></td>
        <td class="num calc-missing-column"><input type="number" min="0" max="${sc.n}" step="1" inputmode="numeric" data-missing="${sc.name}" value="${esc(m[sc.name] ?? "")}" placeholder="0" aria-label="${esc(t("{scale}: nicht beantwortete Items", { scale: sc.label }))}"></td>
      </tr><tr class="calc-error-row"><td colspan="4"><span class="calc-error" id="calc-f-${sc.name}" aria-live="polite"></span></td></tr>`;
    }
  }
  return `
    <p class="calc-help">${instruction}</p>
    <div class="calc-help">${texts.scores_instruction}</div>
    <fieldset class="calc-group calc-row"><legend>${t("Wurden alle Items des Fragebogens beantwortet?")}</legend>
      ${radios("complete", [["yes", t("Ja")], ["no", t("Nein, einzelne Items fehlen")]], state.complete ? "yes" : "no")}
    </fieldset>
    <div class="calc-input-frame"><table class="calc-input-table${state.complete ? " calc-no-missing" : ""}">
      <thead><tr><th scope="col">${t("Skala")}</th><th scope="col" class="num">${t("Items")}</th><th scope="col" class="num">${t("Summenwert")}</th>
      <th scope="col" class="num calc-missing-column">${t("nicht beantwortet")}</th></tr></thead>
      <tbody>${rows}</tbody>
    </table></div>`;
}

function itemsHTML() {
  const a = store("responses");
  const n = instrument().n_items;
  const allowed = codingText(state.coding);
  let grid = "";
  for (let start = 1; start <= n; start += 10) {
    const end = Math.min(n, start + 9);
    let fields = "";
    for (let p = start; p <= end; p++) {
      fields += `<label class="calc-item"><span>${p}</span><input type="text" inputmode="numeric" maxlength="1" autocomplete="off" data-pos="${p}" value="${esc(a[p] ?? "")}" aria-label="${t("Item {number}", { number: p })}"></label>`;
    }
    grid += `<div class="calc-item-row"><span class="calc-item-row-head">${start}–${end}</span>${fields}</div>`;
  }
  return `
    <p class="calc-help">${t("Antworten in der Reihenfolge des Papierbogens eintragen ({allowed}). Nicht beantwortete Items bleiben leer.", { allowed })}
    ${t("Nach jeder Ziffer springt die Eingabe zum nächsten Item. Umgepolte Items so eintragen, wie sie angekreuzt wurden; die Umpolung übernimmt der Rechner.")}</p>
    <details class="calc-quick"><summary>${t("Schnelleingabe: alle Antworten als Ziffernfolge einfügen")}</summary>
      <p class="calc-help">${t("Ziffern nacheinander, Leerzeichen und Kommas werden ignoriert. Fehlende Antworten als Punkt oder Bindestrich.")}</p>
      <textarea rows="3" class="calc-quick-field" aria-label="${t("Antworten als Ziffernfolge")}"></textarea>
      <button type="button" class="btn btn-outline-secondary btn-sm" data-action="quick">${t("Übernehmen")}</button>
    </details>
    <div class="calc-item-grid">${grid}</div>
    <p class="calc-counter" aria-live="polite"></p>
    <span class="calc-error" id="calc-f-items" aria-live="polite"></span>`;
}

function showEntry() {
  const target = root.querySelector("#calc-input");
  target.innerHTML = state.mode === "items" ? itemsHTML() : sumsHTML();
  if (state.mode === "items") countItems();
}

function countItems() {
  const a = store("responses");
  const n = instrument().n_items;
  const count = Object.values(a).filter((v) => v !== "" && v !== undefined).length;
  const counter = root.querySelector(".calc-counter");
  if (counter) counter.textContent = t("{count} von {n} Items beantwortet", { count, n });
}

// --------------------------------------------------------------------------
// Checking the entries
// --------------------------------------------------------------------------

function setError(id, text) {
  const el = root.querySelector("#" + id);
  if (el) el.textContent = text || "";
  return !text;
}

function validate() {
  let ok = true;
  root.querySelectorAll(".calc-error").forEach((e) => { e.textContent = ""; });
  root.querySelectorAll(".calc-invalid").forEach((e) => e.classList.remove("calc-invalid"));

  if (state.frame !== "overall") {
    const a = Number(state.age);
    if (state.age === "" || !Number.isInteger(a) || a < 18 || a > 110) {
      ok = setError("calc-f-age", t("Bitte ein ganzzahliges Alter zwischen {min} und {max} Jahren eingeben.", { min: 18, max: 110 })) && ok;
    }
    if (!state.gender) ok = setError("calc-f-gender", t("Bitte auswählen.")) && ok;
  }

  if (state.mode === "sums") {
    const s = store("sums");
    const m = store("missing");
    const k = state.coding;
    for (const g of entryScales()) {
      for (const sc of g.scales) {
        const missing = state.complete || m[sc.name] === "" || m[sc.name] === undefined ? 0 : Number(m[sc.name]);
        let text = "";
        if (!Number.isInteger(missing) || missing < 0 || missing > sc.n) {
          text = fill(texts.error_too_many_missing, { n: sc.n });
        } else if (s[sc.name] === "" || s[sc.name] === undefined) {
          text = missing === sc.n ? "" : t("Bitte den Summenwert eintragen.");
        } else {
          const value = Number(s[sc.name]);
          const answered = sc.n - missing;
          if (!Number.isInteger(value) || value < 0) text = t("Bitte eine ganze Zahl ab 0 eintragen.");
          else if (value > (3 + k) * answered) text = texts.error_sum_too_high;
          else if (k === 1 && value < answered) text = t("Bei der Kodierung 1 bis 4 ist der Summenwert mindestens so groß wie die Zahl der beantworteten Items.");
        }
        if (text) {
          ok = setError("calc-f-" + sc.name, text) && ok;
          root.querySelector(`[data-sum="${sc.name}"]`)?.classList.add("calc-invalid");
        }
      }
    }
  } else {
    const a = store("responses");
    const lo = state.coding === 1 ? 1 : 0;
    let invalid = 0;
    let answered = 0;
    for (const [pos, v] of Object.entries(a)) {
      if (v === "" || v === undefined) continue;
      const w = Number(v);
      if (!Number.isInteger(w) || w < lo || w > lo + 3) {
        invalid++;
        root.querySelector(`[data-pos="${pos}"]`)?.classList.add("calc-invalid");
      } else answered++;
    }
    if (invalid) ok = setError("calc-f-items", t("{count} Eingabe(n) außerhalb des Bereichs {from} bis {to} (rot markiert).", { count: invalid, from: lo, to: lo + 3 })) && ok;
    else if (!answered) ok = setError("calc-f-items", t("Bitte mindestens eine Antwort eintragen.")) && ok;
  }
  return ok;
}

// --------------------------------------------------------------------------
// Result
// --------------------------------------------------------------------------

function frameText(fr) {
  const R = texts.results;
  if (fr.frame === "overall") return R.frame_overall;
  if (fr.frame === "cell") return fill(R.frame_cell, { gender: R.gender_labels[fr.gender], age_group: R.age_group_labels[fr.age_group] });
  return fill(R.frame_age, { gender: R.gender_labels[fr.gender], age: fr.age });
}

function flags(r) {
  const R = texts.results;
  let f = "";
  if (r.flag_missing) f += `<sup>${R.flag_missing}</sup>`;
  if (r.flag_extrap) f += `<sup>${R.flag_extrapolated}</sup>`;
  return f;
}

function tableHTML(rows, names, { primary = [], heads = {}, total = false, title = "" } = {}) {
  const R = texts.results;
  let html = `<div class="calc-table-frame" tabindex="0" role="region" aria-label="${esc(title)}"><table class="calc-table"><thead><tr>
    <th scope="col">${R.col_scale}</th><th scope="col" class="num">${R.col_items}</th><th scope="col" class="num">${R.col_sum}</th>
    <th scope="col" class="num">${R.col_mean}</th><th scope="col" class="num">${R.col_T}</th><th scope="col" class="num">${R.col_pctl}</th>
    <th scope="col" class="num">${R.col_ci}</th></tr></thead><tbody>`;
  for (const r of rows) {
    if (heads[r.scale]) html += `<tr class="calc-header-row"><th colspan="7" scope="colgroup">${esc(heads[r.scale])}</th></tr>`;
    const cls = r.scale === "total" && total ? "calc-total" : primary.includes(r.scale) ? "calc-primary" : "";
    const ci = isNumber(r.T_lo) && isNumber(r.T_hi) ? `${fmt(r.T_lo)}–${fmt(r.T_hi)}` : "–";
    html += `<tr${cls ? ` class="${cls}"` : ""}><th scope="row">${esc(names[r.scale])}</th>
      <td class="num">${r.n_answered}/${r.n_items}</td><td class="num">${fmt(r.sum, 0)}</td><td class="num">${fmt(r.raw, 2)}</td>
      <td class="num"><b>${fmt(r.T)}</b>${flags(r)}</td><td class="num">${fmtPercentile(r.pctl)}</td><td class="num">${ci}</td></tr>`;
  }
  return html + "</tbody></table></div>";
}

function highItemsHTML(res) {
  const R = texts.results;
  const i = instrument();
  const internal = Object.entries(res.x || {}).filter(([, v]) => v === 3).map(([k]) => Number(k));
  let html = `<h3>${R.high_items_heading}</h3>`;
  if (!internal.length) return html + `<p>${R.high_items_none}</p>`;
  const position = new Map(i.form_order.map((k, p) => [k, p + 1]));
  const scale = (k) => {
    if (i.facets) {
      const f = Object.keys(i.facets).find((f) => i.facets[f].includes(k));
      if (f) return labels().facets[f] || f;
    }
    const d = Object.keys(i.domains).find((d) => typeof i.domains[d][0] === "number" && i.domains[d].includes(k));
    return d ? labels().domains[d] : "";
  };
  const rows = internal.map((k) => ({ pos: position.get(k), k })).sort((a, b) => a.pos - b.pos)
    .map(({ pos, k }) => `<tr><td class="num">${pos}</td><td>${esc(scale(k))}${i.reverse.includes(k) ? ` <span class="calc-muted">(${R.reversed_marker})</span>` : ""}</td></tr>`).join("");
  return html + `<p>${R.high_items_text} ${t("Die Itemtexte stehen im Fragebogen.")}</p>
    <div class="calc-table-frame" tabindex="0" role="region" aria-label="${esc(R.high_items_heading)}"><table class="calc-table calc-narrow"><thead><tr><th scope="col" class="num">${t("Nr. im Bogen")}</th>
    <th scope="col">${R.col_item_facet}</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

function resultHTML(res) {
  const R = texts.results;
  const i = instrument();
  const name = labels().instruments[state.version];
  const frText = frameText(res.frame);
  const date = new Date().toLocaleDateString(locale(), { year: "numeric", month: "long", day: "numeric" });
  const domainNames = { ...labels().domains, total: labels().total };

  const n = texts.norms;
  const answered = Object.values(store("responses")).filter((v) => v !== "" && v !== undefined).length;
  const input = state.mode === "items" ? t("{mode} ({answered} von {n} Items)", { mode: R.mode_items, answered, n: i.n_items }) : R.mode_scores;
  const bandTexts = [R.severity_labels.mild, R.severity_labels.moderate, R.severity_labels.severe];
  const domainRows = [...res.domains, res.total];

  let html = `<div class="calc-result-head">
    <div>${state.example ? `<p class="calc-example-tag">${t("Beispieldaten einer erfundenen Person")}</p>` : ""}
      <h2 id="calc-result-title">${R.heading}: ${esc(name)}</h2>
      <p class="calc-meta">${t("Eingabe: {input}, Kodierung {coding}", { input, coding: codingText(state.coding) })}<br>
        ${t("Normgrundlage: {norm}", { norm: `${esc(n.title)}, ${esc(n.short)}` })}<br>
        ${t("Bezugsgruppe: {group}", { group: esc(frText) })}<br>
        ${t("Ausgewertet am {date}.", { date })}</p></div>
    <label class="calc-code">${t("Chiffre oder Notiz für den Ausdruck")} <input type="text" maxlength="60" autocomplete="off"></label>
  </div>`;
  for (const h of res.frame.notes) html += `<div class="calc-note">${R[h]}</div>`;

  // The domain profile comes first, like the score in the other calculators
  html += `<figure class="calc-figure nc-statistic"><h3>${R.fig_domains_heading}</h3>` +
    domainProfile(domainRows, domainRows.map((r) => domainNames[r.scale]), bandTexts, name, frText) +
    `<figcaption class="calc-small">${R.fig_caption_domains}</figcaption></figure>`;

  html += `<h3>${R.table_domains_heading}</h3>` + tableHTML(domainRows, domainNames, { total: true, title: R.table_domains_heading });
  html += `<p class="calc-small">${texts.total.footnote}</p>`;
  let missing = domainRows.some((r) => r.flag_missing);
  let extrap = domainRows.some((r) => r.flag_extrap);

  if (res.facets) {
    const order = Object.values(def.facet_display).flat();
    const heads = {};
    for (const [d, f] of Object.entries(def.facet_display)) heads[f[0]] = labels().domains[d];
    const primary = Object.values(def.facet_display).length ? Object.keys(def.facet_display).flatMap((d) => i.domains[d]) : [];
    const ft = order.map((f) => res.facets.find((r) => r.scale === f));
    html += `<h3>${R.table_facets_heading}</h3>` + tableHTML(ft, labels().facets, { primary, heads, title: R.table_facets_heading });
    html += `<p class="calc-small">${R.footnote_facets_primary}</p>`;
    missing = missing || ft.some((r) => r.flag_missing);
    extrap = extrap || ft.some((r) => r.flag_extrap);
  } else if (state.version === "bfplus_m") {
    html += `<p class="calc-small">${R.footnote_bfm}</p>`;
  }
  html += `<p class="calc-small">${R.footnote_pctl}</p>`;
  if (missing) html += `<p class="calc-small">${R.footnote_missing}</p>`;
  if (extrap) html += `<p class="calc-small">${R.footnote_extrapolated}</p>`;
  const approximate = res.frame.frame === "age" && [...domainRows, ...(res.facets || [])].some((r) => r.approx);
  if (approximate) html += `<p class="calc-small">${R.footnote_age_interval}</p>`;

  if (res.facets) {
    const groups = Object.entries(def.facet_display).map(([d, facets]) => ({
      title: labels().domains[d],
      rows: facets.map((f) => {
        const r = res.facets.find((x) => x.scale === f);
        return { label: labels().facets[f], primary: i.domains[d].includes(f), T: r.T, T_lo: r.T_lo, T_hi: r.T_hi, flag_missing: r.flag_missing };
      }),
    }));
    html += `<figure class="calc-figure"><h3>${R.fig_facets_heading}</h3>` + facetProfile(groups, name, frText) +
      `<figcaption class="calc-small">${R.fig_caption_facets}</figcaption></figure>`;
  }

  if (state.mode === "items") html += highItemsHTML(res);

  html += `<details class="nc-doc nc-doc-result"><summary>${t("Normgrundlage: Was steckt dahinter?")}</summary>${docHTML()}</details>`;
  html += `<details class="nc-doc nc-doc-result"><summary>${R.how_to_read_heading}</summary><div class="nc-reading-guide">${R.how_to_read}
    <p>${t("Was die Arten von Punktwerten und Intervallen unterscheidet, erklärt die Seite {link}.", { link: overviewLink() })}</p></div></details>`;
  html += `<div class="calc-source"><p><b>${t("Normen:")}</b> ${t("{source} Normtabellen: {link} ({license}), Stand der Normdateien {date}.", {
    source: esc(manifest.source), link: archiveLink(), license: esc(manifest.license), date: esc(manifest.created) })}</p>
    <p><b>${t("Auswertung:")}</b> ${t("Open Norms, Normrechner {instrument}, Version {version} (opennorms.org). Berechnet im Browser; die Eingaben wurden nicht übertragen oder gespeichert.", {
    instrument: "PID-5", version: esc(CORE_VERSION) })}
    ${t("Die Ergebnisse ersetzen keine klinische Beurteilung.")}</p></div>`;
  html += PREVIEW
    ? `<div class="calc-actions calc-no-print">
        <button type="button" class="btn btn-outline-secondary" data-action="new">${t("Neue Auswertung")}</button>
        <span class="calc-muted">${t("Drucken, Speichern als PDF und CSV-Export sind in dieser Vorschau abgeschaltet; auf opennorms.org stehen sie hier.")}</span></div>`
    : `<div class="calc-actions calc-no-print">
        <button type="button" class="btn btn-primary" data-action="print">${t("Drucken oder als PDF speichern")}</button>
        <button type="button" class="btn btn-outline-secondary" data-action="csv">${t("Tabelle als CSV speichern")}</button>
        <button type="button" class="btn btn-outline-secondary" data-action="new">${t("Neue Auswertung")}</button></div>`;
  return html;
}

function csvFrom(res) {
  const names = { ...labels().domains, ...labels().facets, total: labels().total };
  // German: semicolon and decimal comma; English: comma and decimal point
  const german = currentLanguage() === "de";
  const separator = german ? ";" : ",";
  const num = (x, s = 1) => (isNumber(x) ? (german ? x.toFixed(s).replace(".", ",") : x.toFixed(s)) : "");
  const header = [t("Ebene"), t("Skala"), t("Items beantwortet"), t("Items gesamt"), t("Summe"), t("Mittelwert"), t("T-Wert"),
    t("Intervall unten"), t("Intervall oben"), t("Prozentrang"), t("weniger als 80 % beantwortet"), t("extrapoliert")];
  const level = { domain: t("Domäne"), facet: t("Facette"), total: t("Gesamt") };
  const yes = t("ja");
  const no = t("nein");
  const rows = [...res.domains, res.total, ...(res.facets || [])].map((r) => [
    level[r.level], names[r.scale], r.n_answered, r.n_items, num(r.sum, 0), num(r.raw, 4), num(r.T), num(r.T_lo), num(r.T_hi),
    num(isNumber(r.pctl) ? r.pctl * 100 : null, 1), r.flag_missing ? yes : no, r.flag_extrap ? yes : no]);
  const meta = [
    ["# " + t("{instrument}; Bezugsgruppe: {group}; Kodierung {coding}", {
      instrument: labels().instruments[state.version], group: frameText(res.frame), coding: codingText(state.coding) })],
    ["# " + t("Normen: {source} ({license}); Rechner {version}", { source: manifest.source, license: manifest.license, version: CORE_VERSION })]];
  const field = (v) => {
    const s = String(v);
    return s.includes(separator) || /["\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return "﻿" + [...meta, header, ...rows].map((r) => r.map(field).join(separator)).join("\r\n");
}

let lastResult = null;

async function calculate({ scroll = true } = {}) {
  const status = root.querySelector(".calc-status");
  if (!validate()) {
    status.textContent = t("Bitte die markierten Angaben prüfen.");
    root.querySelector(".calc-invalid, .calc-error:not(:empty)")?.scrollIntoView({ behavior: "smooth", block: "center" });
    return;
  }
  status.textContent = t("Normtabellen werden geladen …");
  try {
    const withAge = state.frame === "age" && ["f", "m"].includes(state.gender);
    const [cells, age] = await Promise.all([loadCellNorms(state.version), withAge ? loadAgeNorms(state.version) : null]);
    const input = {
      version: state.version, mode: state.mode, coding: state.coding, frame: state.frame,
      gender: state.frame === "overall" ? "" : state.gender,
      age: state.frame === "overall" || state.age === "" ? null : Number(state.age),
    };
    if (state.mode === "items") {
      input.responses = store("responses");
    } else {
      input.sums = store("sums");
      input.missing = state.complete ? {} : store("missing");
    }
    lastResult = evaluate(def, input, { cells, age });
    const target = root.querySelector("#calc-result");
    target.innerHTML = resultHTML(lastResult);
    target.hidden = false;
    status.textContent = "";
    if (scroll) {
      target.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
      target.focus({ preventScroll: true });
    }
  } catch (e) {
    status.textContent = texts.results.load_error + " (" + e.message + ")";
  }
}

function loadExample() {
  Object.assign(state, {
    version: EXAMPLE.version, mode: EXAMPLE.mode, coding: EXAMPLE.coding, frame: EXAMPLE.frame,
    gender: EXAMPLE.gender, age: EXAMPLE.age, complete: true,
  });
  state.sums[EXAMPLE.version] = Object.fromEntries(Object.entries(EXAMPLE.sums).map(([k, v]) => [k, String(v)]));
  state.missing[EXAMPLE.version] = {};
  root.innerHTML = formHTML();
  showEntry();
  state.example = true;
}

// --------------------------------------------------------------------------
// Events
// --------------------------------------------------------------------------

function resultOutdated() {
  state.example = false;
  const target = root.querySelector("#calc-result");
  if (target && !target.hidden) {
    target.hidden = true;
    root.querySelector(".calc-status").textContent = t("Eingaben geändert: bitte erneut auswerten.");
  }
}

function bind() {
  root.addEventListener("change", (ev) => {
    const el = ev.target;
    if (el.name === "version") { state.version = el.value; showEntry(); resultOutdated(); }
    else if (el.name === "mode") { state.mode = el.value; showEntry(); resultOutdated(); }
    else if (el.name === "coding") { state.coding = Number(el.value); if (state.mode === "items") showEntry(); resultOutdated(); }
    else if (el.name === "frame") {
      state.frame = el.value;
      root.querySelector(".calc-person").hidden = el.value === "overall";
      resultOutdated();
    } else if (el.name === "gender") { state.gender = el.value; resultOutdated(); }
    else if (el.name === "complete") {
      state.complete = el.value === "yes";
      root.querySelector(".calc-input-table").classList.toggle("calc-no-missing", state.complete);
      resultOutdated();
    }
  });

  root.addEventListener("input", (ev) => {
    const el = ev.target;
    if (el.name === "age") { state.age = el.value; resultOutdated(); return; }
    if (el.dataset.sum) { store("sums")[el.dataset.sum] = el.value; resultOutdated(); return; }
    if (el.dataset.missing) { store("missing")[el.dataset.missing] = el.value; resultOutdated(); return; }
    if (el.dataset.pos) {
      const v = el.value.trim();
      store("responses")[el.dataset.pos] = v;
      el.classList.remove("calc-invalid");
      countItems();
      resultOutdated();
      if (v !== "") {
        const next = root.querySelector(`[data-pos="${Number(el.dataset.pos) + 1}"]`);
        if (next) { next.focus(); next.select(); }
      }
    }
  });

  root.addEventListener("keydown", (ev) => {
    const el = ev.target;
    if (!el.dataset || !el.dataset.pos) return;
    const pos = Number(el.dataset.pos);
    const go = (p) => { const neighbor = root.querySelector(`[data-pos="${p}"]`); if (neighbor) { ev.preventDefault(); neighbor.focus(); neighbor.select(); } };
    if (ev.key === "Backspace" && el.value === "") go(pos - 1);
    else if (ev.key === "ArrowRight") go(pos + 1);
    else if (ev.key === "ArrowLeft") go(pos - 1);
    else if (ev.key === "ArrowDown") go(pos + 10);
    else if (ev.key === "ArrowUp") go(pos - 10);
  });

  root.addEventListener("submit", (ev) => { ev.preventDefault(); calculate(); });

  root.addEventListener("click", (ev) => {
    const button = ev.target.closest("[data-action]");
    if (!button) return;
    const action = button.dataset.action;
    if (action === "example") {
      loadExample();
      calculate();
    } else if (action === "quick") {
      const text = root.querySelector(".calc-quick-field").value.replace(/[\s,;]/g, "");
      const a = store("responses");
      const n = instrument().n_items;
      for (let p = 1; p <= n; p++) {
        const c = text[p - 1];
        a[p] = c === undefined || c === "." || c === "-" ? "" : c;
      }
      showEntry();
      resultOutdated();
    } else if (action === "print") {
      window.print();
    } else if (action === "csv" && lastResult) {
      const blob = new Blob([csvFrom(lastResult)], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `pid5-normwerte-${state.version}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } else if (action === "new") {
      state.example = false;
      state.sums[state.version] = {};
      state.missing[state.version] = {};
      state.responses[state.version] = {};
      showEntry();
      const target = root.querySelector("#calc-result");
      target.hidden = true;
      target.innerHTML = "";
      root.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  });

  // Show the expanded explanations in the printout
  let opened = [];
  window.addEventListener("beforeprint", () => {
    opened = [...root.querySelectorAll("#calc-result details:not([open])")];
    opened.forEach((d) => { d.open = true; });
  });
  window.addEventListener("afterprint", () => { opened.forEach((d) => { d.open = false; }); opened = []; });
}

// --------------------------------------------------------------------------
// Start
// --------------------------------------------------------------------------

async function start() {
  if (!root) return;
  try {
    [def, texts, manifest] = await Promise.all([loadDefinition(), loadTexts(), loadManifest()]);
  } catch (e) {
    root.innerHTML = `<p class="calc-note">${t("Der Rechner konnte nicht geladen werden ({message}).", { message: esc(e.message) })}</p>`;
    return;
  }
  root.innerHTML = formHTML();
  showEntry();
  bind();
  if (PREVIEW) {
    loadExample();
    calculate({ scroll: false });
  }
}

start();
