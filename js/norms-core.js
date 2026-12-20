// norms-core.js
// Looks up norm values in norm tables: forms the raw score (from the total
// score or from item responses), determines the reference group, and finds
// the table value and interval. Pure functions without page dependencies;
// they run in the browser and in Node.
//
// Data: data/norms/<instrument>.json. Each file describes the raw score of the
// instrument (or several normed scales from one item entry), optionally the
// item entry, and one or more sets of norms ("sources"): for example the table
// published in the validation article, model-based norms, the common metric,
// or norms computed with normpipe.
// Published tables are taken over unchanged from the articles; the calculator
// does not interpolate but names the neighboring rows where there are gaps.
// Each set of norms determines how its point value arises (pointValueType)
// and which interval it gives (at most one).

import { t, field } from "./i18n.js";

export const CORE_VERSION = "1.3.0";

const EPS = 1e-9;
const isNumber = (x) => typeof x === "number" && Number.isFinite(x);

// Round half up to `digits` decimals. The tables give means rounded
// (e.g. 37/16 = 2.3125 -> 2.31; 38/16 = 2.375 -> 2.38).
export function round(x, digits) {
  const f = 10 ** digits;
  return Math.round(x * f + EPS) / f;
}

// "2,31" or "2.31" -> 2.31; empty input -> null; otherwise NaN
export function parseNumber(text) {
  const s = String(text ?? "").trim().replace(",", ".");
  if (s === "") return null;
  return /^[+-]?(\d+\.?\d*|\.\d+)$/.test(s) ? Number(s) : NaN;
}

// ---------------------------------------------------------------------------
// Raw score
// ---------------------------------------------------------------------------

// Smallest and largest sum score. For items with different ranges
// (PDS-ICD-11) the file states the range explicitly.
export function sumRange(r) {
  return {
    sumMin: r.sum_min ?? r.items * r.item_min,
    sumMax: r.sum_max ?? r.items * r.item_max,
  };
}

// input = { mode: "sum" | "mean", value: number }
// Returns { raw } or { error }. For means, `raw` is rounded to the decimals
// of the table, and `exact` is the unrounded value.
export function rawScore(def, input) {
  const r = def.raw_score;
  const { mode, value } = input;
  if (value === null || value === undefined) return { error: "empty" };
  if (!isNumber(value)) return { error: t("Bitte eine Zahl eingeben.") };
  const { sumMin, sumMax } = sumRange(r);

  if (mode === "sum") {
    if (!Number.isInteger(value)) return { error: t("Der Summenwert ist eine ganze Zahl.") };
    if (value < sumMin || value > sumMax) {
      return { error: t("Der Summenwert liegt zwischen {min} und {max}.", { min: sumMin, max: sumMax }) };
    }
    if (r.type === "sum") return { raw: value, exact: value };
    const exact = value / r.items;
    return { raw: round(exact, r.decimals), exact };
  }
  if (mode === "mean" && r.type === "mean") {
    if (value < r.item_min - EPS || value > r.item_max + EPS) {
      return { error: t("Der Mittelwert liegt zwischen {min} und {max}.", { min: r.item_min, max: r.item_max }) };
    }
    return { raw: round(value, r.decimals), exact: value };
  }
  return { error: t("Diese Eingabeart passt nicht zum Instrument.") };
}

// ---------------------------------------------------------------------------
// Normed scales
// ---------------------------------------------------------------------------

// A file describes one normed score in `raw_score`, or several normed scales
// that share one item entry in `raw_score.scales` (CAMSQ: Self-Certainty and
// Other-Certainty). Each scale gives `id`, `label`, `items` (the numbers of its
// items in the questionnaire), and `explanation`, and takes `type`,
// `item_min`, `item_max`, and `decimals` from `raw_score` unless it gives its
// own. Each set of norms then has the tables of each scale in `scales.<id>`:
//   rows, percentile_ranks, extrapolated   as in a set of norms of one score
//   interval   only `values`; type, format, and level are in the interval
//              of the set of norms
//   n_eff      effective size per group id, where it differs between scales
// Reference groups, groups, and columns are the same for all scales.
//
// normedScales returns one entry { id, def } per normed score. `def` has the
// form of a file with one normed score (raw score and tables of the scale), so
// that all functions of this file apply to it. A file without `scales` gives
// one entry with id null and the file itself.
export function normedScales(def) {
  const r = def.raw_score;
  if (!Array.isArray(r.scales)) return [{ id: null, def }];
  // label, explanation, and sum range of the whole entry do not apply to a scale
  const { scales, label, label_en, explanation, explanation_en, sum_min, sum_max, ...shared } = r;
  return scales.map((s) => ({
    id: s.id,
    def: {
      ...def,
      raw_score: { ...shared, ...s, items: s.items.length, item_numbers: s.items },
      sources: def.sources.map((q) => scaleSource(q, s.id)),
    },
  }));
}

function scaleSource(q, id) {
  const { scales, ...source } = q;
  const table = scales?.[id];
  if (!table) return source;
  const { interval, n_eff, ...rest } = table;
  Object.assign(source, rest);
  if (interval) source.interval = { ...q.interval, ...interval };
  if (n_eff) source.groups = q.groups.map((g) => (isNumber(n_eff[g.id]) ? { ...g, n_eff: n_eff[g.id] } : g));
  return source;
}

// ---------------------------------------------------------------------------
// Item entry
// ---------------------------------------------------------------------------

// The scoring key is in raw_score.item_entry:
//   blocks     [{ items: [numbers in the questionnaire], values: [min, max], points?: [...] }]
//              `values` is the range of the entry. `points` assigns a score to
//              every entry (min, min + 1, …), for example 2-1-0-1-2 for the
//              bipolar items of the PDS-ICD-11; without `points` the entry
//              itself counts.
//   reversed   numbers of the items whose entry is reversed (min + max − x)
//   subscales  [{ id, name, items, type: "sum" | "mean", decimals? }]
export function itemPlan(def) {
  const entry = def.raw_score.item_entry;
  if (!entry) return null;
  const reversed = new Set(entry.reversed ?? []);
  const items = [];
  entry.blocks.forEach((b, block) => {
    for (const number of b.items) {
      items.push({ number, block, min: b.values[0], max: b.values[1], points: b.points ?? null, reversed: reversed.has(number) });
    }
  });
  return { items, blocks: entry.blocks, subscales: entry.subscales ?? [] };
}

// Score of a valid entry according to the scoring key
export function itemScore(item, x) {
  if (item.points) return item.points[x - item.min];
  return item.reversed ? item.min + item.max - x : x;
}

const list = (numbers) => numbers.join(", ");

// responses = { item number: "entry" }. Returns
//   { points, missing, invalid, answered, n, sum, subscales, error? }
// `sum` and the subscales exist only when all items involved are validly
// answered: the norm tables are based on complete questionnaires. For a
// normed scale (normedScales), `sum` covers the items of the scale.
export function scoreItems(def, responses) {
  const plan = itemPlan(def);
  if (!plan) return { error: t("Für dieses Instrument ist keine Itemeingabe hinterlegt.") };
  const points = {};
  const missing = [];
  const invalid = [];
  for (const it of plan.items) {
    const s = String(responses?.[it.number] ?? "").trim();
    if (s === "") { missing.push(it.number); continue; }
    const x = parseNumber(s);
    if (!Number.isInteger(x) || x < it.min || x > it.max) { invalid.push(it.number); continue; }
    points[it.number] = itemScore(it, x);
  }
  const n = plan.items.length;
  const answered = n - missing.length - invalid.length;
  const sumOf = (numbers) => numbers.reduce((s, number) => s + points[number], 0);
  const complete = (numbers) => numbers.every((number) => points[number] !== undefined);

  const subscales = plan.subscales.map((s) => {
    const items = plan.items.filter((it) => s.items.includes(it.number));
    const pMin = (it) => (it.points ? Math.min(...it.points) : it.min);
    const pMax = (it) => (it.points ? Math.max(...it.points) : it.max);
    const min = items.reduce((a, it) => a + pMin(it), 0);
    const max = items.reduce((a, it) => a + pMax(it), 0);
    const decimals = s.type === "mean" ? (s.decimals ?? 2) : 0;
    const divisor = s.type === "mean" ? s.items.length : 1;
    const raw = complete(s.items) ? round(sumOf(s.items) / divisor, decimals) : null;
    return { id: s.id, name: field(s, "name"), type: s.type, items: s.items, decimals, raw, min: min / divisor, max: max / divisor };
  });

  const result = { points, missing, invalid, answered, n, sum: null, subscales };
  if (invalid.length) {
    const ranges = [...new Set(plan.items.filter((it) => invalid.includes(it.number)).map((it) => t("{from} bis {to}", { from: it.min, to: it.max })))];
    result.error = t("Ungültige Eingabe bei Item {items} (erlaubt: {ranges}).", { items: list(invalid), ranges: ranges.join(t(" bzw. ")) });
  } else if (missing.length === n) {
    result.error = "empty";
  } else if (missing.length) {
    result.error = t("Es fehlen Antworten bei Item {items}. Die Normen beruhen auf vollständig beantworteten Bögen; bitte alle Items eintragen.", { items: list(missing) });
  } else {
    result.sum = sumOf(def.raw_score.item_numbers ?? plan.items.map((it) => it.number));
  }
  return result;
}

// ---------------------------------------------------------------------------
// Reference group
// ---------------------------------------------------------------------------

const inAgeRange = (g, age) => {
  const [from, to] = g.age;
  return (from === null || age >= from) && (to === null || age <= to);
};

// choice = { type: "total" | "gender" | "age" | "gender_age", gender: "f" | "m", age: number }
// Returns { group } or { error }
export function findGroup(source, choice) {
  const { type, gender, age } = choice;
  if (!source.reference_groups.includes(type)) return { error: t("Für diese Normgrundlage gibt es diese Bezugsgruppe nicht.") };
  const groups = source.groups;
  if (type === "total") {
    const g = groups.find((x) => x.id === "total");
    return g ? { group: g } : { error: t("Keine Gesamtnorm vorhanden.") };
  }
  const byGender = type !== "age";
  if (byGender && gender !== "f" && gender !== "m") return { error: "gender" };
  if (type === "gender") {
    const g = groups.find((x) => x.gender === gender && !x.age);
    return g ? { group: g } : { error: t("Keine Norm für dieses Geschlecht vorhanden.") };
  }
  if (age === null || age === undefined) return { error: "age" };
  if (!isNumber(age) || !Number.isInteger(age)) return { error: t("Bitte das Alter in ganzen Jahren eingeben.") };
  const candidates = groups.filter((x) => x.age && (byGender ? x.gender === gender : !x.gender));
  const g = candidates.find((x) => inAgeRange(x, age));
  if (g) return { group: g };
  const lowest = Math.min(...candidates.map((x) => x.age[0] ?? -Infinity));
  const highest = Math.max(...candidates.map((x) => x.age[1] ?? Infinity));
  const span = t("{from} bis {to}", { from: Number.isFinite(lowest) ? lowest : "…", to: Number.isFinite(highest) ? highest : "…" });
  return { error: t("Für {age} Jahre gibt es keine Normgruppe (Tabelle: {span} Jahre).", { age, span }) };
}

// ---------------------------------------------------------------------------
// Intervals
// ---------------------------------------------------------------------------

// Interval of a source, at most one, with `type`:
//   individual   confidence interval around the estimated true score: the
//                person's measurement error with fixed norm values
//   integrated   also the uncertainty of the norm values themselves
// An interval only for the uncertainty of the norm value (the norm band in
// normpipe tables) says nothing about the person and is not imported.
// `per_column: true` means that `values[row]` has one entry per column
// (reference group); otherwise the value applies to the only column.
export const INTERVAL_TYPES = ["individual", "integrated"];

export function intervalSpec(source) {
  return source.interval ? { type: "individual", ...source.interval } : null;
}

// Interval for a table row, if the source gives one:
//   format "bounds":         lower and upper bound are in the table
//   format "standard_error": table value ± z × factor × standard error
//                            (factor converts the standard error to T points)
// options = { column: index of the group from 0 }
export function interval(source, row, value, options = {}) {
  const iv = intervalSpec(source);
  if (!iv) return null;
  let w = iv.values[row];
  if (iv.per_column) w = w?.[options.column ?? 0];
  if (w === null || w === undefined) return null;
  if (iv.format === "bounds") {
    if (!isNumber(w[0]) || !isNumber(w[1])) return null;
    return { lower: w[0], upper: w[1], level: iv.level, type: iv.type };
  }
  if (iv.format === "standard_error") {
    const se = w * (iv.factor ?? 1);
    return { lower: value - iv.z * se, upper: value + iv.z * se, level: iv.level, se, type: iv.type };
  }
  throw new Error(`Unknown interval format ${iv.format}`);
}

// ---------------------------------------------------------------------------
// Point value and percentile rank
// ---------------------------------------------------------------------------

// How the point value of a set of norms arises:
//   cumulative       T score from the percentile rank P(X ≤ x), via the normal distribution
//   midpoint         T score from the percentile rank P(X < x) + ½·P(X = x)
//   linear           T = 50 + 10 · (x − M) / SD of the norm sample
//   model            estimate of the true score in a measurement model (IRT)
//   percentile_rank  the table gives percentile ranks instead of T scores
export function pointValueType(source) {
  if (source.score === "PR") return "percentile_rank";
  if (source.basis === "model" || source.basis === "common_metric") return "model";
  if (source.transformation === "linear") return "linear";
  return source.percentile_rank === "midpoint" ? "midpoint" : "cumulative";
}

// Distribution function of the standard normal distribution (Abramowitz &
// Stegun 26.2.17, error below 7.5 · 10⁻⁸)
export function phi(z) {
  const k = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989422804014327 * Math.exp(-z * z / 2);
  const p = d * k * (0.31938153 + k * (-0.356563782 + k * (1.781477937 + k * (-1.821255978 + k * 1.330274429))));
  return z >= 0 ? 1 - p : p;
}

// Percentile rank (0 to 100) of a T score on a normally distributed scale
export const percentileFromT = (tScore) => 100 * phi((tScore - 50) / 10);

// Percentile rank for a result of lookUp. `origin` is "table" when the norm
// table gives the percentile rank (normpipe), otherwise "converted": from the
// T score via the normal distribution, which holds for T scores from an area
// transformation and for model estimates on the T scale. Linear T scores and
// percentile rank tables give null.
//   { status: "exact", value } | { status: "between", from, to } | { status: "above" | "below", limit }
export function percentileFor(source, e) {
  const type = pointValueType(source);
  if (type === "linear" || type === "percentile_rank") return null;
  if (e.status === "exact") {
    return isNumber(e.percentile)
      ? { status: "exact", value: e.percentile, origin: "table" }
      : { status: "exact", value: percentileFromT(e.value), origin: "converted" };
  }
  if (e.status === "between") {
    return { status: "between", from: percentileFromT(e.lower.value), to: percentileFromT(e.upper.value), origin: "converted" };
  }
  if (e.status === "above" || e.status === "below") {
    return { status: e.status, limit: percentileFromT(e.limit.value), origin: "converted" };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Lookup
// ---------------------------------------------------------------------------

// Raw score -> score (T). Returns `status`:
//   exact    { value, raw }
//   between  { lower: {raw, value}, upper: {raw, value} }   raw score missing in the table
//   below    { limit: {raw, value} }                        below the first row
//   above    { limit: {raw, value} }                        above the last row
function rawToScore(rows, column, raw) {
  const z = rows.filter((r) => isNumber(r[column])).map((r) => ({ raw: r[0], value: r[column] }));
  if (z.length === 0) return { status: "empty" };
  const hit = z.find((r) => Math.abs(r.raw - raw) < EPS);
  if (hit) return { status: "exact", ...hit };
  if (raw < z[0].raw) return { status: "below", limit: z[0] };
  if (raw > z[z.length - 1].raw) return { status: "above", limit: z[z.length - 1] };
  const i = z.findIndex((r) => r.raw > raw);
  return { status: "between", lower: z[i - 1], upper: z[i] };
}

// Score -> raw score (percentile rank table as for the RFQ-6). The table gives
// the scale value for each percentile rank; wanted is the percentile range of
// a value.
//   exact    { from, to }   the value is in the table (a range for ties)
//   between  { from, to }   the value lies between two table rows
//   below    { limit }      below the smallest tabulated percentile rank
//   above    { limit }      above the largest tabulated percentile rank
function scoreToRaw(rows, column, raw) {
  const z = rows.filter((r) => isNumber(r[column])).map((r) => ({ score: r[0], raw: r[column] }));
  if (z.length === 0) return { status: "empty" };
  const equal = z.filter((r) => Math.abs(r.raw - raw) < EPS);
  if (equal.length) return { status: "exact", from: equal[0].score, to: equal[equal.length - 1].score };
  const lower = z.filter((r) => r.raw < raw).pop();
  const upper = z.find((r) => r.raw > raw);
  if (!lower) return { status: "below", limit: upper.score };
  if (!upper) return { status: "above", limit: lower.score };
  return { status: "between", from: lower.score, to: upper.score };
}

export function lookUp(source, groupId, raw) {
  const column = source.columns.indexOf(groupId) + 1;
  if (column === 0) throw new Error(`Unknown group ${groupId}`);
  if (source.direction === "score_to_raw") return scoreToRaw(source.rows, column, raw);
  const e = rawToScore(source.rows, column, raw);
  if (e.status === "exact") {
    const row = source.rows.findIndex((r) => Math.abs(r[0] - e.raw) < EPS);
    const iv = interval(source, row, e.value, { column: column - 1 });
    if (iv) e.interval = iv;
    // Additions from normpipe: percentile rank (0 to 100) and extrapolation flag per group
    const pr = source.percentile_ranks?.[row]?.[column - 1];
    if (isNumber(pr)) e.percentile = pr;
    if (source.extrapolated?.[row]?.[column - 1]) e.extrapolated = true;
  }
  return e;
}

// Grid matching for conversion tables that contain every possible raw score
// (Table S4 of the common metric). The table rounds means differently from
// the other norm tables (3.625 appears there as 3.62). The unrounded value is
// therefore set to the nearest possible raw score (sum ÷ number of items), and
// the nearest table row is used.
export function gridRawScore(def, source, exact) {
  const r = def.raw_score;
  const step = r.type === "mean" ? 1 / r.items : 1;
  const sum = Math.round(exact / step + EPS);
  const possible = sum * step;
  let best = null;
  for (const z of source.rows) {
    const distance = Math.abs(z[0] - possible);
    if (!best || distance < best.distance) best = { raw: z[0], distance };
  }
  const tolerance = r.type === "mean" ? 0.5 * 10 ** -r.decimals + EPS : EPS;
  return best && best.distance <= tolerance
    ? { raw: best.raw, possible, sum: r.type === "mean" ? sum : possible }
    : null;
}

// T score bands as in the PID-5 calculator: from 60 mildly, from 65
// moderately, from 70 severely elevated. On a bipolar scale (raw_score.polarity
// "bipolar"), where low values can stand out as well, the mirrored bands apply
// below: up to 40 mildly, up to 35 moderately, up to 30 severely reduced.
export function band(tScore, polarity = "unipolar") {
  if (!isNumber(tScore)) return null;
  if (tScore >= 70) return "severe";
  if (tScore >= 65) return "moderate";
  if (tScore >= 60) return "mild";
  if (polarity !== "bipolar") return null;
  if (tScore <= 30) return "severe_low";
  if (tScore <= 35) return "moderate_low";
  if (tScore <= 40) return "mild_low";
  return null;
}

export const POLARITIES = ["unipolar", "bipolar"];

// Polarity of a raw score: unipolar unless the norm file says bipolar
export function polarity(rawScore) {
  return rawScore?.polarity === "bipolar" ? "bipolar" : "unipolar";
}

// ---------------------------------------------------------------------------
// Whole procedure
// ---------------------------------------------------------------------------

// input = { source: id, mode: "sum" | "mean" | "items", value, responses,
//           choice: { type, gender, age } }
export function evaluate(def, input) {
  const source = def.sources.find((q) => q.id === input.source);
  if (!source) return { error: { source: t("Unbekannte Normgrundlage.") } };
  if (source.available === false) return { error: { source: field(source, "reason") } };
  const error = {};
  let items = null;
  let raw;
  if (input.mode === "items") {
    items = scoreItems(def, input.responses);
    if (items.error) {
      error.items = items.error;
      raw = { error: "items" };
    } else {
      raw = rawScore(def, { mode: "sum", value: items.sum });
    }
  } else {
    raw = rawScore(def, input);
  }
  if (raw.error && raw.error !== "items") error.value = raw.error;
  const g = findGroup(source, input.choice);
  if (g.error) error.group = g.error;
  if (Object.keys(error).length) return { error, source, items };
  if (source.matching === "grid") {
    const grid = gridRawScore(def, source, raw.exact);
    if (grid) {
      const result = lookUp(source, g.group.id, grid.raw);
      return { source, group: g.group, raw: raw.raw, exact: raw.exact, grid, result, items };
    }
  }
  const result = lookUp(source, g.group.id, raw.raw);
  return { source, group: g.group, raw: raw.raw, exact: raw.exact, result, items };
}
