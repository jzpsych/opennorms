// pid5-core.js
// Scoring of the PID-5 and its short forms: scale scores, reference group,
// norm values. Pure functions without page dependencies; they run in the
// browser and in Node.
//
// In substance a port of pid5_platform.R (version 2026-09-14) of the formr
// platform. The R version remains the reference: tests/compare_with_r.mjs
// checks both against each other. Comments name the corresponding R function.
//
// Data sources (see pid5-load.js):
//   scales.json            scoring key (item assignment, reversed items, ...)
//   norms_<version>.csv    norm tables for the total population / gender x age group
//   age_<version>.json     norms by year of age with their integrated intervals
//                          (compact, see tools/prepare_pid5_norms.py)

import { t } from "./i18n.js";

// 2.0.0: revised norms (ages 20 to 85) with exact intervals by year of age.
// The scoring still corresponds to pid5_platform.R 2026-09-14.
export const CORE_VERSION = "2.0.0";

// ---------------------------------------------------------------------------
// Numerics as R uses them
// ---------------------------------------------------------------------------

function twoSum(a, b) {
  const s = a + b;
  const bv = s - a;
  return [s, (a - (s - bv)) + (b - bv)];
}

function split(a) {
  const c = 134217729 * a; // 2^27 + 1
  const high = c - (c - a);
  return [high, a - high];
}

function twoProduct(a, b) {
  const p = a * b;
  const [ah, al] = split(a);
  const [bh, bl] = split(b);
  return [p, ((ah * bh - p) + ah * bl + al * bh) + al * bl];
}

// Mean as R's mean(): R sums in extended precision and corrects once. The
// result is practically always the correctly rounded mean of the input
// values; reproduced here with double-double arithmetic.
export function meanR(values) {
  const n = values.length;
  if (n === 0) return NaN;
  let s = 0;
  let error = 0;
  for (const x of values) {
    const [sum, e] = twoSum(s, x);
    s = sum;
    error += e;
  }
  const [high, low] = twoSum(s, error);
  const q = high / n;
  const [p, pe] = twoProduct(q, n);
  return q + (((high - p) - pe) + low) / n;
}

// round(x, 1) as in R >= 4.0: the nearest value with one decimal, for an
// exact tie the even digit.
export function roundR1(x) {
  if (!Number.isFinite(x)) return x;
  const lower = Math.floor(x * 10) / 10;
  const upper = Math.ceil(x * 10) / 10;
  const dl = Math.abs(x - lower);
  const du = Math.abs(upper - x);
  if (dl < du) return lower;
  if (du < dl) return upper;
  return Math.round(lower * 10) % 2 === 0 ? lower : upper;
}

// round(m) for whole numbers as in R (IEC 60559: halves to the even number)
function roundHalfEven(x) {
  const f = Math.floor(x);
  const d = x - f;
  if (d < 0.5) return f;
  if (d > 0.5) return f + 1;
  return f % 2 === 0 ? f : f + 1;
}

const isNumber = (x) => typeof x === "number" && Number.isFinite(x);
const NA = null;

// ---------------------------------------------------------------------------
// CSV (RFC 4180, with quotes, as the norm tables use them)
// ---------------------------------------------------------------------------

export function parseCSV(text) {
  const rows = [];
  let field = "";
  let row = [];
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else inQuotes = false;
      } else field += c;
    } else if (c === '"') inQuotes = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.length > 1 || row[0] !== "") rows.push(row);
      row = [];
    } else field += c;
  }
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  const header = rows.shift();
  return rows.map((r) => Object.fromEntries(header.map((k, j) => [k, r[j]])));
}

// ---------------------------------------------------------------------------
// Preparing the norm tables
// ---------------------------------------------------------------------------

// norms_<version>.csv -> lookup structure. The order of the rows is kept,
// because for equal distances R takes the first row (which.min).
export function cellNormsFrom(csvText) {
  const index = new Map();
  for (const r of parseCSV(csvText)) {
    const key = [r.level, r.scale, r.gender, r.age_group].join("|");
    if (!index.has(key)) index.set(key, { raw: [], T: [], lo: [], hi: [], p: [], x: [] });
    const e = index.get(key);
    e.raw.push(parseFloat(r.raw));
    e.T.push(parseFloat(r.T));
    e.lo.push(r.T_int_lo === undefined || r.T_int_lo === "" || r.T_int_lo === "NA" ? NA : parseFloat(r.T_int_lo));
    e.hi.push(r.T_int_hi === undefined || r.T_int_hi === "" || r.T_int_hi === "NA" ? NA : parseFloat(r.T_int_hi));
    e.p.push(parseFloat(r.pctl_med));
    e.x.push(r.extrapolation === "1" || r.extrapolation === "TRUE");
  }
  return { type: "cells", index };
}

// age_<version>.json -> lookup structure
export function ageNormsFrom(json) {
  if (json.format !== "pid5-age-norms-2") throw new Error(t("Unbekanntes Format der altersgenauen Normen"));
  return { type: "age", ages: json.ages, scales: json.scales };
}

// R: which.min(abs(raw_col - value)) – first position of the smallest distance
export function nearestRow(grid, value) {
  if (!isNumber(value) || grid.length === 0) return -1;
  let best = 0;
  let bestDistance = Math.abs(grid[0] - value);
  for (let i = 1; i < grid.length; i++) {
    const d = Math.abs(grid[i] - value);
    if (d < bestDistance) { best = i; bestDistance = d; }
  }
  return best;
}

// ---------------------------------------------------------------------------
// Scale scores (R: pf_score_items, pf_score_from_vector, pf_score_sums)
// ---------------------------------------------------------------------------

function rowFrom(scale, level, values) {
  const answered = values.filter(isNumber);
  const sum = answered.length ? answered.reduce((a, b) => a + b, 0) : NA;
  return {
    scale, level, n_items: values.length, n_answered: answered.length,
    sum, raw: answered.length ? sum / answered.length : NA,
  };
}

// Item responses. `responses`: object position on the form -> response as on
// the form (coding 0: 0..3, coding 1: 1..4), missing = null/undefined/"".
export function scoreItems(def, version, responses, coding = 0) {
  const inst = def.instruments[version];
  const x = {}; // internal item number -> 0..3 (reversed), otherwise null
  const ids = inst.item_numbering === "full"
    ? [...new Set(Object.values(inst.facets).flat())].sort((a, b) => a - b)
    : Array.from({ length: inst.n_items }, (_, i) => i + 1);
  for (const id of ids) x[id] = NA;
  inst.form_order.forEach((internal, pos0) => {
    const raw = responses[pos0 + 1];
    if (raw === undefined || raw === null || raw === "") return;
    let v = Number(raw);
    if (!Number.isFinite(v)) return;
    v = v - (coding === 1 ? 1 : 0);
    if (v < 0 || v > 3) return; // as in R: outside the range -> missing
    x[internal] = v;
  });
  for (const r of inst.reverse) if (isNumber(x[r])) x[r] = 3 - x[r];
  return scoreVector(def, version, x);
}

export function scoreVector(def, version, x) {
  const inst = def.instruments[version];
  const get = (list) => list.map((id) => (isNumber(x[id]) ? x[id] : NA));
  let facets = null;
  if (inst.facets) {
    facets = Object.entries(inst.facets).map(([f, list]) => rowFrom(f, "facet", get(list)));
  }
  const itemMean = new Set(inst.item_mean_domains || []);
  const domains = Object.entries(inst.domains).map(([d, parts]) => {
    if (inst.domain_type === "item_mean" || itemMean.has(d)) {
      const list = typeof parts[0] === "number" ? parts : parts.flatMap((f) => inst.facets[f]);
      return rowFrom(d, "domain", get(list));
    }
    const ft = facets.filter((r) => parts.includes(r.scale));
    const sums = ft.map((r) => r.sum).filter(isNumber);
    const means = ft.map((r) => r.raw).filter(isNumber);
    return {
      scale: d, level: "domain",
      n_items: ft.reduce((a, r) => a + r.n_items, 0),
      n_answered: ft.reduce((a, r) => a + r.n_answered, 0),
      sum: sums.length ? sums.reduce((a, b) => a + b, 0) : NA,
      raw: means.length ? meanR(means) : NA,
    };
  });
  const total = rowFrom("total", "total", get(inst.total_items));
  return { facets, domains, total, x, items_available: true };
}

// Sum scores. `sums`/`missing`: object scale -> number. Facets for the PID-5
// and PID-5-SF, domains for the PID-5-BF and PID5BF+M.
export function scoreSums(def, version, sums, missing = {}, coding = 0) {
  const inst = def.instruments[version];
  const level = inst.report_facets ? "facet" : "domain";
  const key = level === "facet" ? inst.facets : inst.domains;
  const count = (k) => {
    const ids = key[k];
    return typeof ids[0] === "number" ? ids.length : ids.reduce((a, f) => a + inst.facets[f].length, 0);
  };
  const tab = Object.keys(key).map((k) => {
    const n = count(k);
    let s = sums[k];
    s = s === undefined || s === null || s === "" || !Number.isFinite(Number(s)) ? NA : Number(s);
    let m = missing[k];
    m = m === undefined || m === null || m === "" || !Number.isFinite(Number(m)) ? 0 : Number(m);
    m = Math.max(0, Math.min(n, roundHalfEven(m)));
    const answered = n - m;
    if (s !== NA && coding === 1) s = s - answered;
    let raw = NA;
    if (s === NA || answered === 0) { s = NA; raw = NA; } else {
      s = Math.max(0, Math.min(3 * answered, s));
      raw = s / answered;
    }
    return { scale: k, level, n_items: n, n_answered: answered, sum: s, raw };
  });
  const totalFrom = (rows) => {
    const answered = rows.reduce((a, r) => a + r.n_answered, 0);
    const sw = rows.map((r) => r.sum).filter(isNumber);
    const sm = sw.length ? sw.reduce((a, b) => a + b, 0) : NA;
    return {
      scale: "total", level: "total", n_items: rows.reduce((a, r) => a + r.n_items, 0),
      n_answered: answered, sum: sm, raw: sm === NA || answered === 0 ? NA : sm / answered,
    };
  };
  if (level === "domain") {
    return {
      facets: null, domains: tab,
      total: totalFrom(tab.filter((r) => inst.total_domains.includes(r.scale))),
      items_available: false,
    };
  }
  const domains = Object.entries(inst.domains).map(([d, parts]) => {
    const ft = tab.filter((r) => parts.includes(r.scale));
    const domainSums = ft.map((r) => r.sum).filter(isNumber);
    const means = ft.map((r) => r.raw).filter(isNumber);
    return {
      scale: d, level: "domain",
      n_items: ft.reduce((a, r) => a + r.n_items, 0),
      n_answered: ft.reduce((a, r) => a + r.n_answered, 0),
      sum: domainSums.length ? domainSums.reduce((a, b) => a + b, 0) : NA,
      raw: means.length ? meanR(means) : NA,
    };
  });
  return { facets: tab, domains, total: totalFrom(tab), items_available: false };
}

// ---------------------------------------------------------------------------
// Reference group (R: pf_resolve_frame)
// ---------------------------------------------------------------------------

// Age band of an age. The norms cover ages 20 to 85 (def.age_groups.range);
// from the minimum age of the calculator (def.age_groups.min_age, 18) up to
// 19 the first band is used.
export function ageGroup(def, age) {
  const b = def.age_groups.breaks; // [20, 35, 50, 65]
  if (!isNumber(age) || age < def.age_groups.min_age) return NA;
  for (let i = b.length - 1; i >= 0; i--) if (age >= b[i]) return def.age_groups.labels[i];
  return def.age_groups.labels[0];
}

// Returns frame, gender, age, age_group, notes (keys of texts)
export function resolveFrame(def, choice, gender, age, ageNormsAvailable) {
  let frame = choice || "overall";
  const g = gender || "";
  const a = isNumber(age) ? age : NA;
  const notes = [];
  if (frame !== "overall") {
    if (g !== "m" && g !== "f") { notes.push("frame_fallback_gender"); frame = "overall"; }
    else if (a === NA || a < def.age_groups.min_age) { notes.push("frame_fallback_age"); frame = "overall"; }
  }
  if (frame === "age" && !ageNormsAvailable) { notes.push("frame_fallback_age_table"); frame = "cell"; }
  if (frame !== "overall") {
    const [from, to] = def.age_groups.range; // [20, 85]
    if (a < from) notes.push(frame === "age" ? "frame_age_below_range" : "frame_band_below_range");
    if (a > to) notes.push(frame === "age" ? "frame_age_above_range" : "frame_band_above_range");
  }
  const ag = frame !== "overall" ? ageGroup(def, a) : NA;
  return {
    frame, gender: frame === "overall" ? "all" : g, age: a,
    age_group: frame === "overall" ? "all" : ag, notes,
  };
}

// ---------------------------------------------------------------------------
// Looking up norm values (R: pf_lookup, pf_add_norms)
// ---------------------------------------------------------------------------

export function lookUp(norms, level, scale, raw, fr) {
  const empty = { T: NA, T_lo: NA, T_hi: NA, pctl: NA, extrap: NA };
  if (!isNumber(raw)) return empty;
  if (fr.frame === "age") {
    const s = norms.scales[level + "|" + scale];
    if (!s) return empty;
    // ages 18 and 19 get the norms for 20, ages above 85 those for 85
    const amin = norms.ages[0];
    const amax = norms.ages[norms.ages.length - 1];
    const a = Math.min(Math.max(fr.age, amin), amax);
    const ai = norms.ages.indexOf(a); // an age that is not a whole number: no row, as in R
    if (ai < 0 || !s.T10[fr.gender]) return empty;
    const i = nearestRow(s.raw, raw);
    const ok = s.ok[fr.gender][ai];
    return {
      T: s.T10[fr.gender][ai][i] / 10,
      T_lo: s.L10[fr.gender][ai][i] / 10,
      T_hi: s.H10[fr.gender][ai][i] / 10,
      pctl: s.P10000[fr.gender][ai][i] / 10000,
      extrap: !(ok && i >= ok[0] && i <= ok[1]),
    };
  }
  const d = norms.index.get([level, scale, fr.gender, fr.age_group].join("|"));
  if (!d || d.raw.length === 0) return empty;
  const i = nearestRow(d.raw, raw);
  return {
    T: d.T[i], T_lo: d.lo[i], T_hi: d.hi[i], pctl: d.p[i],
    extrap: d.x[i],
  };
}

export function addNorms(def, rows, norms, fr) {
  if (!rows) return null;
  return rows.map((r) => {
    const n = lookUp(norms, r.level, r.scale, r.raw, fr);
    return {
      ...r, ...n,
      flag_missing: isNumber(r.raw) && r.n_answered < def.missing_tolerance * r.n_items,
      flag_none: !isNumber(r.raw),
      flag_extrap: n.extrap === true,
    };
  });
}

// ---------------------------------------------------------------------------
// Whole procedure (R: pf_run)
// ---------------------------------------------------------------------------
// input = { version, mode: "items" | "sums", coding: 0 | 1,
//           responses (mode items) | sums + missing (mode sums),
//           frame: "overall" | "cell" | "age", gender, age }
// norms = { cells: cellNormsFrom(...), age: ageNormsFrom(...) | null }
export function evaluate(def, input, norms) {
  const { version, mode } = input;
  if (!def.instruments[version]) throw new Error(t("Unbekannte Version: {version}", { version }));
  const inst = def.instruments[version];
  const fr = resolveFrame(def, input.frame, input.gender, input.age,
    input.frame === "age" && !!norms.age);
  const use = fr.frame === "age" ? norms.age : norms.cells;
  const sc = mode === "items"
    ? scoreItems(def, version, input.responses || {}, input.coding || 0)
    : scoreSums(def, version, input.sums || {}, input.missing || {}, input.coding || 0);
  return {
    ok: true, version, mode, frame: fr,
    domains: addNorms(def, sc.domains, use, fr),
    total: addNorms(def, [sc.total], use, fr)[0],
    facets: inst.report_facets ? addNorms(def, sc.facets, use, fr) : null,
    x: sc.x || null,
  };
}
