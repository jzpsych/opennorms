// norm-calculator.js – interface of the norm calculators, one page per instrument.
// Binds to <div class="norm-calculator" data-instrument="..."> and loads
// data/norms/<instrument>.json. Everything runs in the browser; entries do not
// leave the device.
//
// Built like the PID-5 calculator: 1 settings (norms, type of entry, reference
// group), 2 entry (total score or item responses), then the result as a
// printable report. Each set of norms brings its type of point value and at
// most one interval; there is no separate switch for intervals. Where several
// normed scales share one item entry (raw_score.scales), the result shows one
// norm value per scale.
//
// The texts are written in German in t(); on English pages, i18n.js
// translates them. field() reads texts from the norm files in the language of
// the page.

import { evaluate, band, polarity, parseNumber, sumRange, itemPlan, normedScales, intervalSpec, pointValueType, percentileFor, CORE_VERSION } from "./norms-core.js";
import { t, field, locale } from "./i18n.js";

const root = document.querySelector(".norm-calculator[data-instrument]");
const DATA = new URL("../data/norms/", import.meta.url);
const OVERVIEW = new URL("../norm-values.html", import.meta.url).href;

const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const isNumber = (x) => typeof x === "number" && Number.isFinite(x);
const fmt = (x, digits = 0) => (isNumber(x) ? x.toLocaleString(locale(), { minimumFractionDigits: digits, maximumFractionDigits: digits }) : "–");
const sentence = (s) => (s ? (/[.!?]$/.test(s) ? s : s + ".") : "");
const withLinks = (s) => esc(s).replace(/https?:\/\/[^\s<]+[^\s<.,;)]/g, (u) => `<a href="${u}">${u}</a>`);
// Citation; its title stays in the language of the publication
const citation = (s) => `<span class="reference">${withLinks(s)}</span>`;
const overviewLink = () => `<a href="${OVERVIEW}">${t("Normwerte und Intervalle")}</a>`;

const REFERENCE = {
  total: t("Gesamtstichprobe"),
  gender: t("nach Geschlecht"),
  age: t("nach Alter"),
  gender_age: t("nach Geschlecht und Alter"),
};
const BAND = {
  mild: t("leicht erhöht"), moderate: t("mäßig erhöht"), severe: t("stark erhöht"),
  mild_low: t("leicht verringert"), moderate_low: t("mäßig verringert"), severe_low: t("stark verringert"),
};
// Orientation values for the rating, by polarity of the scale
const BANDS_TEXT = {
  unipolar: t("Einordnung nach den üblichen Orientierungswerten: ab T 60 leicht, ab T 65 mäßig, ab T 70 stark erhöht."),
  bipolar: t("Einordnung nach den üblichen Orientierungswerten, in beide Richtungen: ab T 60 leicht, ab T 65 mäßig, ab T 70 stark erhöht; bis T 40 leicht, bis T 35 mäßig, bis T 30 stark verringert. Hohe wie niedrige Werte können hier auffällig sein."),
};
const polarityOf = (e) => polarity(e.def.raw_score);

// Origin of the set of norms, where it explains more than the type of point value
const BASIS = {
  common_metric: {
    name: t("Gemeinsame Metrik"),
    text: t("Mehrere Fragebögen zum selben Merkmal sind über ein gemeinsames IRT-Modell auf eine T-Skala gebracht, die auf die Allgemeinbevölkerung bezogen ist. So lassen sich Werte verschiedener Fragebögen vergleichen."),
    link: "https://www.common-metrics.org/",
  },
  bayes: {
    name: t("Bayesianische Normen (normpipe)"),
    text: t("Die Normen sind mit normpipe berechnet. Das Verfahren schätzt die Verteilung der Rohwerte in jeder Bezugsgruppe bayesianisch und gibt an, wie genau die Normwerte sind."),
  },
};

// Types of point value, explained on the page "Norm values and intervals"
const POINT_VALUE = {
  cumulative: {
    short: t("kumulative Häufigkeitsverteilung"),
    name: t("T-Werte aus der kumulativen Häufigkeitsverteilung"),
    text: t("Der Prozentrang ist der Anteil der Normstichprobe mit gleichem oder niedrigerem Rohwert, der T-Wert der Wert der Normalverteilung mit diesem Prozentrang (Flächentransformation)."),
  },
  midpoint: {
    short: t("Prozentrangmitte"),
    name: t("T-Werte aus der Prozentrangmitte"),
    text: t("Der Prozentrang ist der Anteil der Normstichprobe mit niedrigerem Rohwert plus die Hälfte des Anteils mit gleichem Rohwert, der T-Wert der Wert der Normalverteilung mit diesem Prozentrang (Flächentransformation)."),
  },
  linear: {
    short: t("linear nach Mittelwert und Standardabweichung"),
    name: t("Lineare T-Werte"),
    text: t("T = 50 + 10 × (Rohwert − Mittelwert) / Standardabweichung, mit Mittelwert und Standardabweichung der Normstichprobe. Die Form der Rohwertverteilung bleibt erhalten."),
  },
  model: {
    short: t("modellbasiert"),
    name: t("Modellbasierte Schätzung des wahren Werts"),
    text: t("Ein Messmodell der Item-Response-Theorie schätzt aus dem Rohwert die Merkmalsausprägung der Person. Der T-Wert bezieht sich auf die Verteilung des Merkmals in der Bezugsgruppe: 50 ist ihr Mittelwert, 10 ihre Standardabweichung."),
  },
  percentile_rank: {
    short: t("Prozentrangtabelle"),
    name: t("Prozentränge"),
    text: t("Die Tabelle nennt zu Prozenträngen die zugehörigen Rohwerte. Der Rechner gibt den Prozentrang oder Prozentrangbereich des Rohwerts an."),
  },
};

// Types of interval, at most one per set of norms
const INTERVAL = {
  individual: {
    name: t("Konfidenzintervall um den geschätzten wahren Wert"),
    short: (level) => t("{level}-%-Konfidenzintervall", { level }),
    text: t("Es berücksichtigt die Messungenauigkeit des Fragebogens; die Normwerte gelten dabei als fest."),
  },
  integrated: {
    name: t("Integriertes Intervall"),
    short: (level) => t("integriertes {level}-%-Intervall", { level }),
    text: t("Bereich für den wahren Wert der Person. Es berücksichtigt die Messungenauigkeit des Fragebogens und zusätzlich die Unsicherheit der Normwerte, die aus einer Stichprobe geschätzt sind."),
  },
};
const capitalize = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// Percentile rank for display: below 0.5 as "< 1", from 99.5 as "> 99"
function percentileValue(p) {
  if (p < 0.5) return "&lt;&nbsp;1";
  if (p >= 99.5) return "&gt;&nbsp;99";
  return fmt(p, 0);
}

// Percentile rank for a result (percentileFor), short for the table or as part of a sentence
function percentileText(pr, short = false) {
  if (!pr) return "–";
  if (pr.status === "exact") return percentileValue(pr.value);
  if (pr.status === "between") {
    const [a, b] = [percentileValue(pr.from), percentileValue(pr.to)];
    return a === b ? a : short ? `${a}–${b}` : t("zwischen {a} und {b}", { a, b });
  }
  const limit = percentileValue(pr.limit);
  if (pr.status === "above") return pr.limit >= 99.5 ? limit : short ? `≥&nbsp;${limit}` : t("mindestens {limit}", { limit });
  if (pr.status === "below") return pr.limit < 0.5 ? limit : short ? `≤&nbsp;${limit}` : t("höchstens {limit}", { limit });
  return "–";
}

// What the percentile rank means, depending on the type of point value
const PERCENTILE_MEANING = {
  cumulative: t("welcher Anteil der Bezugsgruppe einen niedrigeren oder gleichen Rohwert hat"),
  midpoint: t("welcher Anteil der Bezugsgruppe einen niedrigeren Rohwert hat, zuzüglich der Hälfte des Anteils mit gleichem Rohwert"),
  model: t("welcher Anteil der Bezugsgruppe eine niedrigere Merkmalsausprägung hat als die für die Person geschätzte"),
  percentile_rank: t("welcher Anteil der Bezugsgruppe einen niedrigeren oder gleichen Wert hat"),
};

let def;
let plan;
let scales; // normed scores (normedScales): one, or one per scale of the item entry
const state = {
  source: null, mode: "total", valueMode: "sum", values: {},
  reference: "total", gender: "", age: "", responses: {}, example: false,
};

const currentSource = () => def.sources.find((q) => q.id === state.source);
const availableSources = () => def.sources.filter((q) => q.available !== false);
// Several normed scales from one item entry
const withScales = () => scales[0].id !== null;
const meanScores = () => scales.some((s) => s.def.raw_score.type === "mean");
// Entry field of a normed score in the total score entry
const valueName = (s) => (s.id === null ? "value" : `value-${s.id}`);
// Whether every table of a set of norms has a field (with several scales: the table of every scale)
const inTables = (q, name) => (q.scales ? Object.values(q.scales).every((x) => x[name] !== undefined) : q[name] !== undefined);

// --------------------------------------------------------------------------
// Description of the sets of norms
// --------------------------------------------------------------------------

function referenceList(q) {
  return q.reference_groups.map((b) => (b === "total" ? t("gesamt") : REFERENCE[b])).join(", ");
}

function intervalShort(q) {
  const iv = intervalSpec(q);
  return iv ? INTERVAL[iv.type].short(iv.level) : t("ohne Intervall");
}

function summary(q) {
  const pointValue = POINT_VALUE[pointValueType(q)].short;
  const parts = [q.basis === "common_metric" ? t("gemeinsame Metrik, {pointValue}", { pointValue }) : q.basis === "bayes" ? t("{pointValue}, bayesianisch geschätzt", { pointValue }) : pointValue];
  if (isNumber(q.n)) parts.push(`N = ${fmt(q.n)}`);
  parts.push(t("Bezugsgruppen: {list}", { list: referenceList(q) }));
  parts.push(intervalShort(q));
  return parts.join(" · ");
}

// Where the percentile rank in the result comes from
function percentileDoc(q) {
  const type = pointValueType(q);
  if (type === "percentile_rank") return null;
  if (type === "linear") return t("Nicht angegeben: Lineare T-Werte lassen sich nur bei normalverteilten Rohwerten in Prozentränge umrechnen.");
  if (type === "model") return t("Anteil der Bezugsgruppe mit niedrigerer Merkmalsausprägung als der für die Person geschätzte Wert, aus dem T-Wert über die Normalverteilung berechnet.");
  const convention = type === "midpoint"
    ? t("Anteil der Normstichprobe mit niedrigerem Rohwert plus die Hälfte des Anteils mit gleichem Rohwert")
    : t("Anteil der Normstichprobe mit gleichem oder niedrigerem Rohwert");
  if (inTables(q, "percentile_ranks")) return t("{convention}, aus der Normtabelle.", { convention });
  const parts = [t("{convention}. Die Tabelle nennt T-Werte; der Rechner rechnet sie über die Normalverteilung in Prozentränge zurück.", { convention })];
  if ((q.score_decimals ?? 0) === 0) parts.push(t("Weil die Tabelle ganze T-Werte nennt, ist er auf etwa zwei Punkte genau."));
  return parts.join(" ");
}

// Sizes of a group: n, or the effective n (normpipe), with several normed
// scales the effective n of each scale
function groupSizes(q, g) {
  if (isNumber(g.n)) return { sizes: [g.n], effective: false };
  const sizes = [g.n_eff, ...Object.values(q.scales ?? {}).map((x) => x.n_eff?.[g.id])].filter(isNumber);
  return { sizes, effective: true };
}

function sizeText({ sizes, effective }) {
  const values = { from: fmt(Math.min(...sizes)), to: fmt(Math.max(...sizes)) };
  if (values.from === values.to) return effective ? t("effektives n = {n}", { n: values.from }) : `n = ${values.from}`;
  return effective ? t("effektives n = {from} bis {to}", values) : t("n = {from} bis {to}", values);
}

function groupsText(q) {
  const parts = [];
  const nText = (g) => {
    const size = groupSizes(q, g);
    return size.sizes.length ? ` (${sizeText(size)})` : "";
  };
  const total = q.groups.find((g) => g.id === "total");
  if (total) parts.push(`${esc(field(total, "name"))}${nText(total)}`);
  const genderOnly = q.groups.filter((g) => g.gender && !g.age);
  if (genderOnly.length) parts.push(genderOnly.map((g) => `${esc(field(g, "name"))}${nText(g)}`).join(", "));
  for (const [title, filter] of [[t("nach Geschlecht und Alter"), (g) => g.gender && g.age], [t("nach Alter"), (g) => !g.gender && g.age]]) {
    const gs = q.groups.filter(filter);
    if (!gs.length) continue;
    const each = gs.map((g) => groupSizes(q, g));
    const size = { sizes: each.flatMap((x) => x.sizes), effective: each.some((x) => x.effective && x.sizes.length) };
    // a range for groups of different sizes
    const span = !size.sizes.length ? "" : ` (${size.effective
      ? t("effektives n = {from} bis {to}", { from: fmt(Math.min(...size.sizes)), to: fmt(Math.max(...size.sizes)) })
      : t("n = {from} bis {to}", { from: fmt(Math.min(...size.sizes)), to: fmt(Math.max(...size.sizes)) })})`;
    parts.push(t("{count} Gruppen {title}", { count: gs.length, title }) + span);
  }
  return parts.join("; ");
}

function docHTML(q) {
  const b = BASIS[q.basis];
  const pv = POINT_VALUE[pointValueType(q)];
  const iv = intervalSpec(q);
  const rows = [];
  const text = (name) => field(q, name);
  if (b) rows.push([t("Art"), `<b>${esc(b.name)}.</b> ${esc(b.text)}${b.link ? ` ${t("Mehr dazu:")} ${withLinks(b.link)}` : ""}`]);
  rows.push([t("Punktwert"), `<b>${esc(pv.name)}.</b> ${esc(pv.text)}`]);
  if (text("method")) rows.push([t("Verfahren"), esc(sentence(text("method")))]);
  if (text("sample")) rows.push([t("Stichprobe"), esc(sentence(text("sample")))]);
  rows.push([t("Bezugsgruppen"), groupsText(q) + "."]);
  const pr = percentileDoc(q);
  if (pr) rows.push([t("Prozentrang"), esc(pr)]);
  const explanation = iv ? field(iv, "explanation") : null;
  rows.push([t("Intervall"), iv
    ? `<b>${esc(INTERVAL[iv.type].name)}.</b> ${esc(INTERVAL[iv.type].text)}${explanation ? " " + esc(sentence(explanation)) : ""}`
    : t("Keines. Die Tabelle nennt Punktwerte; die Messungenauigkeit des Fragebogens ist darin nicht abgebildet.")]);
  if (text("location")) rows.push([t("Fundstelle"), esc(sentence(text("location")))]);
  if (text("note")) rows.push([t("Hinweis"), esc(sentence(text("note")))]);
  if (text("citation")) rows.push([t("Quelle"), citation(text("citation"))]);
  if (text("created_with")) rows.push([t("Berechnet mit"), withLinks(text("created_with"))]);
  rows.push([t("Überblick"), t("Alle Arten von Punktwerten und Intervallen: {link}", { link: overviewLink() })]);
  return `<dl class="nc-doc-list">${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("")}</dl>`;
}

// --------------------------------------------------------------------------
// Form
// --------------------------------------------------------------------------

function radios(name, options, current) {
  return options.map(([value, text, extra]) =>
    `<label class="calc-choice"><input type="radio" name="${name}" value="${esc(value)}"${String(current) === String(value) ? " checked" : ""}>` +
    ` <span>${text}${extra ? ` <span class="calc-muted">${extra}</span>` : ""}</span></label>`).join("");
}

function sourcesHTML() {
  return def.sources.map((q) => {
    const off = q.available === false;
    return `<div class="nc-source${off ? " nc-off" : ""}">
      <label class="calc-choice"><input type="radio" name="source" value="${esc(q.id)}"${q.id === state.source ? " checked" : ""}${off ? " disabled" : ""}>
        <span><b>${esc(field(q, "title"))}</b> <span class="calc-muted">${esc(field(q, "short"))}</span><br>
        <span class="calc-muted">${off ? `${t("Noch nicht verfügbar.")} ${esc(field(q, "reason"))}` : esc(summary(q))}</span></span></label>
      <details class="nc-doc"><summary>${t("Was steckt dahinter?")}</summary>${docHTML(q)}</details>
    </div>`;
  }).join("");
}

function referenceHTML() {
  const q = currentSource();
  if (!q.reference_groups.includes(state.reference)) state.reference = q.reference_groups[0];
  return radios("reference", q.reference_groups.map((b) => [b, REFERENCE[b]]), state.reference);
}

function personHTML() {
  const q = currentSource();
  const withAge = state.reference === "age" || state.reference === "gender_age";
  const withGender = state.reference === "gender" || state.reference === "gender_age";
  const genderHelp = q.reference_groups.includes("total")
    ? t("Die Normtabelle unterscheidet nur Frauen und Männer. Für Personen, die sich keinem der beiden Geschlechter zuordnen, die Gesamtstichprobe als Bezugsgruppe wählen.")
    : t("Die Normtabelle unterscheidet nur Frauen und Männer.");
  return `
    <label class="calc-field"${withAge ? "" : " hidden"}>${t("Alter der Person in Jahren")}
      <input type="number" name="age" min="0" max="120" step="1" inputmode="numeric" value="${esc(state.age)}" aria-describedby="nc-f-age">
      <span class="calc-error" id="nc-f-age" aria-live="polite"></span>
    </label>
    <fieldset class="calc-group"${withGender ? "" : " hidden"}><legend>${t("Geschlecht der Person")}</legend>
      ${radios("gender", [["f", t("weiblich")], ["m", t("männlich")]], state.gender)}
      <span class="calc-error" id="nc-f-gender" aria-live="polite"></span>
      <p class="calc-help">${genderHelp}</p>
    </fieldset>`;
}

function formHTML() {
  return `
  <form class="calc-form" novalidate>
    <section class="calc-card" aria-labelledby="nc-s1">
      <h2 id="nc-s1" class="calc-step"><span aria-hidden="true">1</span> ${t("Einstellungen")}</h2>
      <div class="calc-example-row">
        <button type="button" class="btn btn-outline-secondary btn-sm" data-action="example">${t("Beispielwerte eintragen")}</button>
        <span class="calc-muted">${t("Eine erfundene Person, um den Rechner auszuprobieren.")}</span>
      </div>
      <fieldset class="calc-group calc-wide"><legend>${t("Normgrundlage")}</legend>
        <div class="nc-sources">${sourcesHTML()}</div>
        <p class="calc-help">${t("Was die Arten von Normwerten und Intervallen unterscheidet, steht unter {link}.", { link: overviewLink() })}</p>
      </fieldset>
      <div class="calc-columns">
        ${plan ? `<fieldset class="calc-group"><legend>${t("Eingabe")}</legend>${radios("mode", [
          ["total", withScales()
            ? (meanScores() ? t("Skalenwerte (Mittel- oder Summenwerte)") : t("Skalenwerte (Summenwerte)"))
            : (meanScores() ? t("Gesamtwert (Mittel- oder Summenwert)") : t("Gesamtwert (Summenwert)"))],
          ["items", t("Itemantworten vom Bogen übertragen")]], state.mode)}</fieldset>` : ""}
        <fieldset class="calc-group"><legend>${t("Bezugsgruppe der Normwerte")}</legend><div class="nc-reference">${referenceHTML()}</div></fieldset>
      </div>
      <div class="calc-person"${state.reference === "total" ? " hidden" : ""}>${personHTML()}</div>
    </section>
    <section class="calc-card" aria-labelledby="nc-s2">
      <h2 id="nc-s2" class="calc-step"><span aria-hidden="true">2</span> ${t("Eingabe")}</h2>
      <div id="nc-input"></div>
    </section>
    <div class="calc-actions">
      <button type="submit" class="btn btn-primary calc-button">${t("Auswerten")}</button>
      <span class="calc-status" role="status" aria-live="polite"></span>
    </div>
  </form>
  <section id="nc-result" class="calc-result" hidden tabindex="-1" aria-labelledby="nc-result-title"></section>`;
}

function totalHTML() {
  const modeChoice = meanScores()
    ? `<fieldset class="calc-group calc-row"><legend>${t("Eingabe als")}</legend>${radios("valueMode", [["mean", t("Mittelwert")], ["sum", t("Summenwert")]], state.valueMode)}</fieldset>`
    : "";
  return modeChoice + scales.map(totalField).join("");
}

// Entry field for the total score of a normed score
function totalField(s) {
  const r = s.def.raw_score;
  const name = valueName(s);
  const { sumMin, sumMax } = sumRange(r);
  const asMean = state.valueMode === "mean" && r.type === "mean";
  const rangeText = asMean
    ? t("{from} bis {to}", { from: fmt(r.item_min, r.decimals), to: fmt(r.item_max, r.decimals) })
    : t("{from} bis {to}", { from: sumMin, to: sumMax });
  const label = esc(field(r, "label"));
  const caption = asMean
    ? t("{label} (Mittelwert)", { label })
    : r.type !== "mean" ? label : withScales() ? t("{label} (Summe der Itemantworten)", { label }) : t("Summe der Itemantworten");
  return `
    <label class="calc-field nc-total-field">${caption}
      <input type="text" name="${name}" inputmode="decimal" autocomplete="off" value="${esc(state.values[name] ?? "")}" aria-describedby="nc-${name}-help nc-f-${name}">
      <span class="calc-help" id="nc-${name}-help">${t("{explanation}; möglich sind {range}.", { explanation: esc(field(r, "explanation")), range: rangeText })}</span>
      <span class="calc-error" id="nc-f-${name}" aria-live="polite"></span>
    </label>`;
}

function itemsHTML() {
  const entry = def.raw_score.item_entry;
  const a = state.responses;
  const blocks = plan.blocks.map((b, i) => {
    const numbers = b.items;
    let grid = "";
    for (let start = 0; start < numbers.length; start += 10) {
      const part = numbers.slice(start, start + 10);
      const fields = part.map((number) => {
        const it = plan.items.find((x) => x.number === number);
        const name = it.reversed ? t("Item {number}, wird umgepolt", { number }) : t("Item {number}", { number });
        return `<label class="calc-item"><span>${number}${it.reversed ? t("<sup>u</sup>") : ""}</span><input type="text" inputmode="numeric" maxlength="1" autocomplete="off" data-item="${number}" value="${esc(a[number] ?? "")}" aria-label="${esc(name)}"></label>`;
      }).join("");
      const head = part.length > 1 ? `${part[0]}–${part[part.length - 1]}` : `${part[0]}`;
      grid += `<div class="calc-item-row"><span class="calc-item-row-head">${head}</span>${fields}</div>`;
    }
    const title = plan.blocks.length > 1
      ? `<p class="nc-block-title">${t("Items {from} bis {to}: Eingabe {min} bis {max}", { from: numbers[0], to: numbers[numbers.length - 1], min: b.values[0], max: b.values[1] })}${b.points ? " " + t("(Punkte {points})", { points: b.points.join("-") }) : ""}</p>` : "";
    return `<div class="nc-block" data-block="${i}">${title}<div class="calc-item-grid">${grid}</div></div>`;
  }).join("");
  const reversed = plan.items.some((it) => it.reversed) ? " " + t("<sup>u</sup> markiert Items, die der Rechner umpolt.") : "";
  return `
    <p class="calc-help">${esc(field(entry, "note"))}${reversed} ${t("Nach jeder Ziffer springt die Eingabe zum nächsten Item; mit den Pfeiltasten wechseln Sie zwischen den Feldern.")}</p>
    <details class="calc-quick"><summary>${t("Schnelleingabe: alle Antworten als Ziffernfolge einfügen")}</summary>
      <p class="calc-help">${t("Ziffern in der Reihenfolge der Items ({n} Stück), Leerzeichen und Kommas werden ignoriert. Fehlende Antworten als Punkt oder Bindestrich.", { n: plan.items.length })}</p>
      <textarea rows="3" class="calc-quick-field" aria-label="${esc(t("Antworten als Ziffernfolge"))}"></textarea>
      <button type="button" class="btn btn-outline-secondary btn-sm" data-action="quick">${t("Übernehmen")}</button>
    </details>
    ${blocks}
    <p class="calc-counter" aria-live="polite"></p>
    <span class="calc-error" id="nc-f-items" aria-live="polite"></span>`;
}

function showEntry() {
  const target = root.querySelector("#nc-input");
  target.innerHTML = state.mode === "items" && plan ? itemsHTML() : totalHTML();
  if (state.mode === "items") countItems();
}

function showSettings() {
  root.querySelector(".nc-reference").innerHTML = referenceHTML();
  const person = root.querySelector(".calc-person");
  person.innerHTML = personHTML();
  person.hidden = state.reference === "total";
}

function countItems() {
  const n = plan.items.length;
  const count = plan.items.filter((it) => String(state.responses[it.number] ?? "").trim() !== "").length;
  const counter = root.querySelector(".calc-counter");
  if (counter) counter.textContent = t("{count} von {n} Items beantwortet", { count, n });
}

// --------------------------------------------------------------------------
// Result
// --------------------------------------------------------------------------

// T scale from 20 to 80 with the bands from 60, 65, and 70 (on a bipolar
// scale also up to 40, 35, and 30). A dot for a table value, a bar for an
// interval or a range.
function tScale(value, from = null, to = null, bipolar = false) {
  const x = (w) => 20 + (Math.min(Math.max(w, 20), 80) - 20) * 10;
  const bar = isNumber(from) && isNumber(to)
    ? `<line x1="${x(from)}" x2="${x(to)}" y1="40" y2="40" class="nc-scale-interval" stroke-width="${isNumber(value) ? 8 : 12}" stroke-linecap="round"/>`
    : "";
  const dot = isNumber(value)
    ? `<circle cx="${x(value)}" cy="40" r="8" fill="currentColor" class="nc-scale-point" stroke-width="2"/>`
    : "";
  const ticks = [20, 30, 40, 50, 60, 70, 80].map((w) =>
    `<line x1="${x(w)}" x2="${x(w)}" y1="64" y2="70" stroke="currentColor"/><text x="${x(w)}" y="86" text-anchor="middle">${w}</text>`).join("");
  const description = isNumber(value)
    ? isNumber(from)
      ? t("T-Wert {value}, Intervall {from} bis {to}", { value: fmt(value, 1), from: fmt(from, 1), to: fmt(to, 1) })
      : t("T-Wert {value}", { value: fmt(value, 1) })
    : isNumber(from) ? t("Bereich von T {from} bis {to}", { from: fmt(from, 1), to: fmt(to, 1) }) : "";
  const low = bipolar
    ? `<rect x="170" y="16" width="50" height="48" fill="#dcebf7"/><rect x="120" y="16" width="50" height="48" fill="#b5d3ee"/>
    <rect x="20" y="16" width="100" height="48" fill="#86b5e0" fill-opacity="0.85"/>
    <g class="nc-scale-band"><text x="195" y="11" text-anchor="middle">${t("Skala|leicht")}</text><text x="145" y="11" text-anchor="middle">${t("Skala|mäßig")}</text><text x="70" y="11" text-anchor="middle">${t("Skala|stark verringert")}</text></g>`
    : "";
  return `<svg class="nc-scale" viewBox="0 0 640 96" role="img" aria-label="${esc(t("Lage auf der T-Skala von 20 bis 80: {description}", { description }))}" xmlns="http://www.w3.org/2000/svg">
    <rect x="420" y="16" width="50" height="48" fill="#fdf0d5"/><rect x="470" y="16" width="50" height="48" fill="#f8c9a0"/>
    <rect x="520" y="16" width="100" height="48" fill="#f28e7a" fill-opacity="0.85"/>
    <g class="nc-scale-band"><text x="445" y="11" text-anchor="middle">${t("Skala|leicht")}</text><text x="495" y="11" text-anchor="middle">${t("Skala|mäßig")}</text><text x="570" y="11" text-anchor="middle">${t("Skala|stark erhöht")}</text></g>${low}
    <line x1="320" x2="320" y1="16" y2="64" stroke="currentColor" stroke-opacity="0.6" stroke-dasharray="4 4"/>
    ${bar}${dot}<line x1="20" x2="620" y1="64" y2="64" stroke="currentColor"/><g class="nc-scale-text">${ticks}</g></svg>`;
}

function badge(value, digits, pole = "unipolar") {
  const b = band(isNumber(value) ? Number(value.toFixed(digits)) : value, pole);
  return b ? `<span class="nc-band nc-band-${b}">${BAND[b]}</span>` : "";
}

function scoreHTML(e) {
  const q = e.source;
  const r = e.result;
  const sd = q.score_decimals ?? 0;
  const rd = e.def.raw_score.decimals;
  const noValues = `<p>${t("Für diese Gruppe enthält die Tabelle keine Werte.")}</p>`;
  if (q.score === "PR") {
    if (r.status === "exact") {
      return r.from === r.to
        ? `<p class="nc-value">${t("Prozentrang {pr}", { pr: r.from })}</p>`
        : `<p class="nc-value">${t("Prozentrang {from} bis {to}", { from: r.from, to: r.to })}</p><p class="calc-small">${t("Mehrere Prozentränge der Tabelle haben denselben Skalenwert.")}</p>`;
    }
    if (r.status === "between") return `<p class="nc-value">${t("Prozentrang zwischen {from} und {to}", { from: r.from, to: r.to })}</p><p class="calc-small">${t("Der Wert liegt zwischen zwei Zeilen der Tabelle, die in Schritten von fünf Prozenträngen geführt ist.")}</p>`;
    if (r.status === "above") return `<p class="nc-value">${t("Prozentrang über {limit}", { limit: r.limit })}</p>`;
    if (r.status === "below") return `<p class="nc-value">${t("Prozentrang unter {limit}", { limit: r.limit })}</p>`;
    return noValues;
  }
  const pole = polarityOf(e);
  const bipolar = pole === "bipolar";
  const pr = percentileFor(q, r);
  const prText = pr ? `<p class="nc-percentile">${t("Prozentrang {pr}", { pr: percentileText(pr) })}</p>` : "";
  if (r.status === "exact") {
    const iv = r.interval;
    const ivText = iv
      ? `<p class="nc-interval">${esc(capitalize(INTERVAL[iv.type].short(iv.level)))}: ${t("T&nbsp;{from} bis {to}", { from: fmt(iv.lower, sd), to: fmt(iv.upper, sd) })}</p>` : "";
    return `<p class="nc-value">T&nbsp;=&nbsp;${fmt(r.value, sd)} ${badge(r.value, sd, pole)}</p>${prText}${ivText}${tScale(r.value, iv?.lower, iv?.upper, bipolar)}`;
  }
  if (r.status === "between") {
    return `<p class="nc-value">${t("T&nbsp;zwischen {from} und {to}", { from: fmt(r.lower.value, sd), to: fmt(r.upper.value, sd) })}</p>${prText}
      <p class="calc-small">${t("Der Rohwert {raw} kommt in der Tabelle nicht vor. Die benachbarten Zeilen sind {lower} (T&nbsp;{tLower}) und {upper} (T&nbsp;{tUpper}).", {
        raw: fmt(e.raw, rd), lower: fmt(r.lower.raw, rd), tLower: fmt(r.lower.value, sd), upper: fmt(r.upper.raw, rd), tUpper: fmt(r.upper.value, sd) })}</p>${tScale(null, r.lower.value, r.upper.value, bipolar)}`;
  }
  if (r.status === "above") {
    return `<p class="nc-value">T&nbsp;≥&nbsp;${fmt(r.limit.value, sd)} ${badge(r.limit.value, sd, pole)}</p>${prText}
      <p class="calc-small">${t("Der Rohwert liegt über dem höchsten Wert, den die Tabelle für diese Gruppe nennt ({raw}).", { raw: fmt(r.limit.raw, rd) })}</p>${tScale(null, r.limit.value, 80, bipolar)}`;
  }
  if (r.status === "below") {
    return `<p class="nc-value">T&nbsp;≤&nbsp;${fmt(r.limit.value, sd)}${bipolar ? " " + badge(r.limit.value, sd, pole) : ""}</p>${prText}
      <p class="calc-small">${t("Der Rohwert liegt unter dem niedrigsten Wert der Tabelle ({raw}).", { raw: fmt(r.limit.raw, rd) })}</p>${tScale(null, 20, r.limit.value, bipolar)}`;
  }
  return noValues;
}

function normValueCell(e) {
  const q = e.source;
  const r = e.result;
  const sd = q.score_decimals ?? 0;
  if (q.score === "PR") {
    if (r.status === "exact") return r.from === r.to ? `PR ${r.from}` : `PR ${r.from}–${r.to}`;
    if (r.status === "between") return `PR ${r.from}–${r.to}`;
    if (r.status === "above") return `PR &gt; ${r.limit}`;
    if (r.status === "below") return `PR &lt; ${r.limit}`;
    return "–";
  }
  if (r.status === "exact") return `<b>${fmt(r.value, sd)}</b>`;
  if (r.status === "between") return `${fmt(r.lower.value, sd)}–${fmt(r.upper.value, sd)}`;
  if (r.status === "above") return `≥ ${fmt(r.limit.value, sd)}`;
  if (r.status === "below") return `≤ ${fmt(r.limit.value, sd)}`;
  return "–";
}

function rawScoreText(e) {
  const r = e.def.raw_score;
  const grid = e.grid;
  const rd = r.decimals;
  const sum = e.items ? e.items.sum : state.valueMode === "sum" ? parseNumber(state.values[e.name]) : null;
  const converted = grid && Math.abs(grid.raw - e.raw) > 1e-9 ? t("in der Umrechnungstabelle als {raw} geführt", { raw: fmt(grid.raw, rd) }) : "";
  let text = fmt(e.raw, rd);
  if (r.type === "mean" && isNumber(sum)) {
    text += ` (${t("Summe {sum} ÷ {items} = {mean}", { sum: fmt(sum), items: r.items, mean: fmt(sum / r.items, 4) })}`;
    text += converted ? `; ${converted})` : ")";
  } else if (r.type === "mean" && converted) {
    text += ` (${converted})`;
  }
  return text;
}

function tableHTML(results) {
  const q = results[0].source;
  const sd = q.score_decimals ?? 0;
  const level = results.map((e) => e.result.interval?.level).find(isNumber);
  const scoreColumn = q.score === "PR" ? t("Prozentrang") : t("T-Wert");
  // Next to T scores is the percentile rank, except for linear T scores
  const withPR = q.score !== "PR" && pointValueType(q) !== "linear";
  const intervalColumn = isNumber(level) ? t("{level}-%-Intervall", { level }) : t("Intervall");
  const [rawColumn, prColumn, ratingColumn] = [t("Rohwert"), t("Prozentrang"), t("Einordnung")];
  // one row per normed score; data-label labels the values when the table appears as a list on narrow screens
  let rows = results.map((e) => {
    const r = e.result;
    const iv = r.interval;
    const rating = q.score !== "PR" && r.status === "exact" ? (BAND[band(Number(r.value.toFixed(sd)), polarityOf(e))] ?? "–") : "–";
    return `<tr class="calc-total"><th scope="row">${esc(field(e.def.raw_score, "label"))}</th><td class="num" data-label="${rawColumn}">${rawScoreText(e)}</td>
    <td class="num" data-label="${scoreColumn}">${normValueCell(e)}</td>${withPR ? `<td class="num" data-label="${prColumn}">${percentileText(percentileFor(q, r), true)}</td>` : ""}<td class="num" data-label="${intervalColumn}">${iv ? `${fmt(iv.lower, sd)}–${fmt(iv.upper, sd)}` : "–"}</td><td data-label="${ratingColumn}">${rating}</td></tr>`;
  }).join("");
  for (const s of results[0].items?.subscales ?? []) {
    const rangeText = s.type === "mean"
      ? t("{from} bis {to}", { from: fmt(s.min, s.decimals), to: fmt(s.max, s.decimals) })
      : t("{from} bis {to}", { from: fmt(s.min), to: fmt(s.max) });
    const type = s.type === "mean" ? t("Mittelwert") : t("Summe");
    rows += `<tr><th scope="row">${esc(s.name)} <span class="calc-muted">(${t("{n} Items, {type} {range}", { n: s.items.length, type, range: rangeText })})</span></th>
      <td class="num" data-label="${rawColumn}">${fmt(s.raw, s.decimals)}</td><td colspan="${withPR ? 4 : 3}" class="calc-muted">${t("keine Normen")}</td></tr>`;
  }
  return `<div class="calc-table-frame" tabindex="0" role="region" aria-label="${esc(t("Ergebnistabelle"))}"><table class="calc-table nc-values"><thead><tr><th scope="col">${t("Skala")}</th><th scope="col" class="num">${rawColumn}</th>
    <th scope="col" class="num">${scoreColumn}</th>${withPR ? `<th scope="col" class="num">${prColumn}</th>` : ""}<th scope="col" class="num">${intervalColumn}</th><th scope="col">${ratingColumn}</th></tr></thead>
    <tbody>${rows}</tbody></table></div>`;
}

function notesHTML(results) {
  const notes = [];
  for (const e of results) {
    const r = e.def.raw_score;
    // with several scales, the note names its scale
    const scale = (text) => (withScales() ? t("{scale}: {text}", { scale: field(r, "label"), text }) : text);
    if (e.result.extrapolated) notes.push(scale(t("Der Rohwert liegt in einem sehr seltenen Bereich, in dem die Normen über die beobachteten Werte hinaus fortgeschrieben sind. Der Normwert ist dort besonders unsicher.")));
    if (e.grid && r.type === "mean" && state.mode === "total" && state.valueMode === "mean" && Math.abs(e.grid.possible - e.exact) > 0.0051) {
      notes.push(scale(t("Der eingegebene Mittelwert ist bei {items} vollständig beantworteten Items nicht möglich. Verwendet wird der nächste mögliche Wert.", { items: r.items })));
    }
  }
  return notes.map((text) => `<div class="calc-note">${esc(text)}</div>`).join("");
}

function footnotesHTML(results) {
  const q = results[0].source;
  const iv = results.map((e) => e.result.interval).find(Boolean);
  const type = pointValueType(q);
  const converted = results.some((e) => percentileFor(q, e.result)?.origin === "converted");
  const parts = [];
  if (iv) {
    const explanation = field(intervalSpec(q), "explanation");
    parts.push(`${capitalize(INTERVAL[iv.type].short(iv.level))}: ${INTERVAL[iv.type].text}${explanation ? " " + sentence(explanation) : ""}`);
  } else if (q.score !== "PR" && results.some((e) => e.result.status === "exact") && !intervalSpec(q)) {
    parts.push(t("Die Tabelle nennt Punktwerte ohne Intervall; die Messungenauigkeit des Fragebogens ist darin nicht abgebildet."));
  }
  if (converted) {
    parts.push(type === "model"
      ? t("Der Prozentrang folgt aus dem T-Wert über die Normalverteilung, die das Messmodell für das Merkmal annimmt.")
      : (q.score_decimals ?? 0) === 0
        ? t("Der Prozentrang ist aus dem T-Wert der Tabelle über die Normalverteilung zurückgerechnet und bei ganzzahligen T-Werten auf etwa zwei Punkte genau.")
        : t("Der Prozentrang ist aus dem T-Wert der Tabelle über die Normalverteilung zurückgerechnet."));
  }
  if (q.score !== "PR") parts.push(...bandsTexts(results));
  if (results[0].items?.subscales?.length) parts.push(t("Für die Subskalen gibt es keine Normen; angegeben sind ihre Rohwerte."));
  return `<p class="calc-small">${parts.map(esc).join(" ")}</p>`;
}

// Orientation values once per polarity; where the scales differ, each text names its scales
function bandsTexts(results) {
  const poles = [...new Set(results.map(polarityOf))];
  if (poles.length === 1) return [BANDS_TEXT[poles[0]]];
  return poles.map((pole) => t("{scale}: {text}", {
    scale: results.filter((e) => polarityOf(e) === pole).map((e) => field(e.def.raw_score, "label")).join(", "),
    text: BANDS_TEXT[pole],
  }));
}

function readingGuideHTML(results) {
  const q = results[0].source;
  const meaning = PERCENTILE_MEANING[pointValueType(q)];
  const paragraphs = [];
  if (q.score !== "PR") {
    paragraphs.push(results.every((e) => polarityOf(e) === "bipolar")
      ? t("Der <b>T-Wert</b> beschreibt, wie der Rohwert im Vergleich zur Bezugsgruppe liegt: T&nbsp;50 entspricht dem Median der Bezugsgruppe, zehn T-Punkte einer Standardabweichung. Die Skala ist bipolar: Hohe wie niedrige Werte können auffällig sein. Ab T&nbsp;60 gilt ein Wert üblicherweise als leicht, ab T&nbsp;65 als mäßig und ab T&nbsp;70 als stark erhöht, bis T&nbsp;40 als leicht, bis T&nbsp;35 als mäßig und bis T&nbsp;30 als stark verringert.")
      : t("Der <b>T-Wert</b> beschreibt, wie der Rohwert im Vergleich zur Bezugsgruppe liegt: T&nbsp;50 entspricht dem Median der Bezugsgruppe, zehn T-Punkte einer Standardabweichung. Ab T&nbsp;60 gilt ein Wert üblicherweise als leicht, ab T&nbsp;65 als mäßig und ab T&nbsp;70 als stark erhöht."));
  }
  if (meaning) paragraphs.push(t("Der <b>Prozentrang</b> gibt an, {meaning}.", { meaning }));
  paragraphs.push(t("Ein <b>Intervall</b> zeigt, wie genau ein Wert ist. Wo eine Normgrundlage keines liefert, ist der Wert trotzdem nur eine Schätzung. Kurze Fragebögen messen ungenauer als lange."));
  paragraphs.push(t("Was die Arten von Punktwerten und Intervallen unterscheidet, erklärt die Seite {link}.", { link: overviewLink() }));
  paragraphs.push(t("Normwerte unterstützen die fachkundige Interpretation. Sie stellen keine Diagnose."));
  return `<div class="nc-reading-guide">${paragraphs.map((p) => `<p>${p}</p>`).join("")}</div>`;
}

// Size of the reference group in the result; with several scales the effective n can differ per scale
function resultSizeText(results) {
  const g = results[0].group;
  if (isNumber(g.n)) return ` (n&nbsp;=&nbsp;${fmt(g.n)})`;
  const sizes = results.map((e) => e.group.n_eff).filter(isNumber);
  if (!sizes.length) return "";
  const [from, to] = [fmt(Math.min(...sizes)), fmt(Math.max(...sizes))];
  return ` (${from === to ? t("effektives n&nbsp;=&nbsp;{n}", { n: from }) : t("effektives n&nbsp;=&nbsp;{from} bis {to}", { from, to })})`;
}

function statisticHTML(results) {
  if (!withScales()) return `<div class="nc-statistic">${scoreHTML(results[0])}</div>`;
  return results.map((e) => `<div class="nc-statistic"><h3 class="nc-statistic-title">${esc(field(e.def.raw_score, "label"))}</h3>${scoreHTML(e)}</div>`).join("");
}

function resultHTML(results) {
  const e = results[0];
  const q = e.source;
  const date = new Date().toLocaleDateString(locale(), { year: "numeric", month: "long", day: "numeric" });
  const input = e.items ? t("Itemantworten ({answered} von {n} Items)", { answered: e.items.answered, n: e.items.n }) : withScales() ? t("Skalenwerte") : t("Gesamtwert");
  const location = field(e.group, "location") ?? field(q, "location");
  const nText = resultSizeText(results);
  const instrument = esc(field(def, "instrument"));
  const norm = `${esc(field(q, "title"))}, ${esc(field(q, "short"))}${location ? `, ${esc(location)}` : ""}`;
  return `<div class="calc-result-head">
      <div>${state.example ? `<p class="calc-example-tag">${t("Beispieldaten einer erfundenen Person")}</p>` : ""}
        <h2 id="nc-result-title">${t("Ergebnis: {instrument}", { instrument })}</h2>
        <p class="calc-meta">${t("Eingabe: {input}", { input })}<br>
          ${t("Normgrundlage: {norm}", { norm })}<br>
          ${t("Bezugsgruppe: {group}", { group: esc(field(e.group, "name")) + nText })}<br>
          ${t("Ausgewertet am {date}.", { date })}</p></div>
      <label class="calc-code">${t("Chiffre oder Notiz für den Ausdruck")} <input type="text" maxlength="60" autocomplete="off"></label>
    </div>
    <div class="nc-statistics">${statisticHTML(results)}</div>
    ${notesHTML(results)}
    <h3>${t("Werte")}</h3>
    ${tableHTML(results)}
    ${footnotesHTML(results)}
    <details class="nc-doc nc-doc-result"><summary>${t("Normgrundlage: Was steckt dahinter?")}</summary>${docHTML(currentSource())}</details>
    <details class="nc-doc nc-doc-result"><summary>${t("So lesen Sie das Ergebnis")}</summary>${readingGuideHTML(results)}</details>
    <div class="calc-source">
      <p><b>${t("Normen:")}</b> ${citation(field(q, "citation"))}</p>
      <p><b>${t("Auswertung:")}</b> ${t("Open Norms, Normrechner {instrument}, Version {version} (opennorms.org). Berechnet im Browser; die Eingaben wurden nicht übertragen oder gespeichert.", { instrument, version: esc(CORE_VERSION) })}</p>
    </div>
    <div class="calc-actions calc-no-print">
      <button type="button" class="btn btn-primary" data-action="print">${t("Drucken oder als PDF speichern")}</button>
      <button type="button" class="btn btn-outline-secondary" data-action="new">${t("Neue Auswertung")}</button>
    </div>`;
}

// --------------------------------------------------------------------------
// Calculation
// --------------------------------------------------------------------------

function setError(id, text, fieldElement) {
  const el = root.querySelector("#" + id);
  if (el) el.textContent = text || "";
  if (fieldElement && text) fieldElement.classList.add("calc-invalid");
}

function calculate({ scroll = true } = {}) {
  const status = root.querySelector(".calc-status");
  root.querySelectorAll(".calc-form .calc-error").forEach((el) => { el.textContent = ""; });
  root.querySelectorAll(".calc-invalid").forEach((el) => el.classList.remove("calc-invalid"));
  const choice = { type: state.reference, gender: state.gender, age: parseNumber(state.age) };
  // one evaluation per normed score; item entry, reference group, and norms are shared
  const results = scales.map((s) => {
    const input = { source: state.source, choice };
    if (state.mode === "items" && plan) {
      input.mode = "items";
      input.responses = state.responses;
    } else {
      input.mode = s.def.raw_score.type === "mean" ? state.valueMode : "sum";
      input.value = parseNumber(state.values[valueName(s)]);
    }
    return { ...evaluate(s.def, input), def: s.def, name: valueName(s) };
  });
  const failed = results.filter((x) => x.error);
  if (failed.length) {
    for (const x of failed) {
      if (x.error.value) setError(`nc-f-${x.name}`, x.error.value === "empty" ? t("Bitte einen Wert eingeben.") : x.error.value, root.querySelector(`[name="${x.name}"]`));
    }
    // errors of the item entry and of the reference group are the same for every scale
    const e = failed.find((x) => x.error.items) ?? failed[0];
    const f = { ...e.error, group: failed.map((x) => x.error.group).find(Boolean), source: failed.map((x) => x.error.source).find(Boolean) };
    if (f.items) {
      setError("nc-f-items", f.items === "empty" ? t("Bitte die Antworten eintragen.") : f.items);
      for (const number of e.items?.invalid ?? []) root.querySelector(`[data-item="${number}"]`)?.classList.add("calc-invalid");
      if (e.items && e.items.missing.length && e.items.missing.length < e.items.n) {
        for (const number of e.items.missing) root.querySelector(`[data-item="${number}"]`)?.classList.add("calc-invalid");
      }
    }
    if (f.group) {
      if (f.group === "gender") setError("nc-f-gender", t("Bitte auswählen."));
      else if (f.group === "age") setError("nc-f-age", t("Bitte das Alter in Jahren eingeben."), root.querySelector('[name="age"]'));
      else setError("nc-f-age", f.group, root.querySelector('[name="age"]'));
    }
    status.textContent = f.source || t("Bitte die markierten Angaben prüfen.");
    root.querySelector(".calc-invalid, .calc-form .calc-error:not(:empty)")?.scrollIntoView({ behavior: "smooth", block: "center" });
    return;
  }
  const target = root.querySelector("#nc-result");
  target.innerHTML = resultHTML(results);
  target.hidden = false;
  status.textContent = "";
  if (scroll) {
    target.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
    target.focus({ preventScroll: true });
  }
}

function resultOutdated() {
  state.example = false;
  const target = root.querySelector("#nc-result");
  if (target && !target.hidden) {
    target.hidden = true;
    root.querySelector(".calc-status").textContent = t("Eingaben geändert: bitte erneut auswerten.");
  }
}

function loadExample() {
  const q = availableSources()[0];
  const reference = ["gender_age", "age", "gender", "total"].find((b) => q.reference_groups.includes(b));
  Object.assign(state, {
    source: q.id, reference, gender: "f", age: "34",
    mode: plan ? "items" : "total", valueMode: meanScores() ? "mean" : "sum", values: {},
  });
  state.responses = Object.fromEntries(Object.entries(def.raw_score.item_entry?.example ?? {}).map(([k, v]) => [Number(k), String(v)]));
  root.innerHTML = formHTML();
  showEntry();
  state.example = true;
}

// --------------------------------------------------------------------------
// Events
// --------------------------------------------------------------------------

function bind() {
  root.addEventListener("change", (ev) => {
    const el = ev.target;
    if (el.name === "source") {
      state.source = el.value;
      showSettings();
      resultOutdated();
    } else if (el.name === "mode") { state.mode = el.value; showEntry(); resultOutdated(); }
    else if (el.name === "valueMode") { state.valueMode = el.value; showEntry(); resultOutdated(); }
    else if (el.name === "reference") { state.reference = el.value; showSettings(); resultOutdated(); }
    else if (el.name === "gender") { state.gender = el.value; resultOutdated(); }
  });

  root.addEventListener("input", (ev) => {
    const el = ev.target;
    if (el.name === "age") { state.age = el.value; resultOutdated(); return; }
    if (el.name === "value" || el.name.startsWith("value-")) { state.values[el.name] = el.value; el.classList.remove("calc-invalid"); resultOutdated(); return; }
    if (el.dataset.item) {
      const v = el.value.trim();
      state.responses[Number(el.dataset.item)] = v;
      el.classList.remove("calc-invalid");
      countItems();
      resultOutdated();
      if (v !== "") {
        const fields = [...root.querySelectorAll("[data-item]")];
        const next = fields[fields.indexOf(el) + 1];
        if (next) { next.focus(); next.select(); }
      }
    }
  });

  root.addEventListener("keydown", (ev) => {
    const el = ev.target;
    if (!el.dataset || !el.dataset.item) return;
    const fields = [...root.querySelectorAll("[data-item]")];
    const i = fields.indexOf(el);
    const go = (k) => { const target = fields[k]; if (target) { ev.preventDefault(); target.focus(); target.select(); } };
    if (ev.key === "Backspace" && el.value === "") go(i - 1);
    else if (ev.key === "ArrowRight") go(i + 1);
    else if (ev.key === "ArrowLeft") go(i - 1);
    else if (ev.key === "ArrowDown") go(i + 10);
    else if (ev.key === "ArrowUp") go(i - 10);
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
      plan.items.forEach((it, k) => {
        const c = text[k];
        state.responses[it.number] = c === undefined || c === "." || c === "-" ? "" : c;
      });
      showEntry();
      resultOutdated();
    } else if (action === "print") {
      window.print();
    } else if (action === "new") {
      state.example = false;
      state.responses = {};
      state.values = {};
      showEntry();
      const target = root.querySelector("#nc-result");
      target.hidden = true;
      target.innerHTML = "";
      root.querySelector(".calc-status").textContent = "";
      root.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  });

  // Show the expanded explanations in the printout
  let opened = [];
  window.addEventListener("beforeprint", () => {
    opened = [...root.querySelectorAll("#nc-result details:not([open])")];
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
    const response = await fetch(new URL(`${root.dataset.instrument}.json`, DATA));
    if (!response.ok) throw new Error(t("Normdaten konnten nicht geladen werden ({status})", { status: response.status }));
    def = await response.json();
  } catch (e) {
    root.innerHTML = `<p class="calc-note">${t("Der Rechner konnte nicht geladen werden ({message}). Bitte die Seite über einen Webserver öffnen, nicht als Datei.", { message: esc(e.message) })}</p>`;
    return;
  }
  plan = itemPlan(def);
  scales = normedScales(def);
  const q = availableSources()[0];
  if (!q) {
    root.innerHTML = `<div class="calc-card"><p>${t("Für dieses Instrument ist noch keine Normgrundlage verfügbar.")}</p>${sourcesHTML()}</div>`;
    return;
  }
  state.source = q.id;
  state.reference = q.reference_groups[0];
  state.valueMode = meanScores() ? "mean" : "sum";
  root.innerHTML = formHTML();
  showEntry();
  bind();
  root.dataset.core = CORE_VERSION;
  root.dataset.ready = "1";
}

start();
