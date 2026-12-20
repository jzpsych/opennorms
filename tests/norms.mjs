// norms.mjs – checks of the published norm tables:  node tests/norms.mjs
// Expected values are read directly from the articles (table given).

import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { evaluate, rawScore, findGroup, lookUp, round, parseNumber, band, polarity, POLARITIES, itemPlan, scoreItems, normedScales, intervalSpec, INTERVAL_TYPES, pointValueType, percentileFromT, percentileFor } from "../js/norms-core.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const folder = join(root, "data", "norms");
const load = (name) => JSON.parse(readFileSync(join(folder, name), "utf8"));

let n = 0;
function check(name, f) {
  f();
  n++;
  console.log("ok  " + name);
}

const result = (def, source, mode, value, choice) => evaluate(def, { source, mode, value, choice });

// --- Structure of all files ---------------------------------------------------

for (const file of readdirSync(folder).filter((d) => d.endsWith(".json"))) {
  check(`${file}: structure and monotonic columns`, () => {
    const def = load(file);
    assert.equal(def.format_version, 3);
    assert.ok(def.instrument && def.raw_score && def.sources.length > 0);
    // polarity: unipolar (default) or bipolar, for the raw score or a single scale
    for (const r of [def.raw_score, ...(def.raw_score.scales ?? [])]) {
      if (r.polarity !== undefined) assert.ok(POLARITIES.includes(r.polarity), `polarity ${r.polarity}`);
    }
    // several normed scales: unique ids, and every set of norms has one table per scale
    const scales = def.raw_score.scales;
    if (scales) {
      assert.equal(new Set(scales.map((s) => s.id)).size, scales.length, "scale ids unique");
      for (const s of scales) assert.ok(s.label && s.explanation && s.items.length > 0, `${s.id}: label, explanation, items`);
      for (const q of def.sources.filter((x) => x.available !== false)) {
        assert.deepEqual(Object.keys(q.scales ?? {}).sort(), scales.map((s) => s.id).sort(), `${q.id}: one table per scale`);
        assert.equal(q.rows, undefined, `${q.id}: rows only in the tables of the scales`);
        if (q.interval) assert.equal(q.interval.values, undefined, `${q.id}: interval values only per scale`);
      }
    }
    for (const q of normedScales(def).flatMap((x) => x.def.sources)) {
      assert.ok(q.id && q.title && q.citation, `${q.id}: required fields`);
      if (q.available === false) {
        assert.ok(q.reason, `${q.id}: reason why the norms are not available`);
        continue;
      }
      assert.equal(new Set(q.columns).size, q.columns.length);
      for (const c of q.columns) assert.ok(q.groups.some((g) => g.id === c), `group ${c} described`);
      for (const row of q.rows) assert.equal(row.length, q.columns.length + 1, `row ${row[0]}`);
      // at most one interval per set of norms, of a known type
      assert.equal(q.intervals, undefined, `${q.id}: no list of intervals`);
      if (q.interval) {
        assert.ok(INTERVAL_TYPES.includes(intervalSpec(q).type), `${q.id}: interval type ${q.interval.type}`);
        assert.equal(q.interval.values.length, q.rows.length, "one interval value per row");
        if (q.interval.per_column) for (const w of q.interval.values) assert.equal(w.length, q.columns.length, `${q.id}: interval per group`);
        else assert.equal(q.columns.length, 1, "intervals without per_column only for single-column tables");
        if (q.interval.format === "bounds" && !q.interval.per_column) {
          q.rows.forEach((row, i) => {
            const [lower, upper] = q.interval.values[i];
            assert.ok(lower <= row[1] && row[1] <= upper, `interval encloses row ${row[0]}`);
          });
        }
      }
      assert.ok(["distribution", "model", "common_metric", "bayes"].includes(q.basis), `${q.id}: basis`);
      // For T scores from a distribution, it is stated how the point value arises
      if (q.score === "T" && (q.basis === "distribution" || q.basis === "bayes")) {
        assert.ok(["cumulative", "midpoint"].includes(q.percentile_rank) || q.transformation === "linear", `${q.id}: percentile-rank convention or linear transformation given`);
      }
      const firstColumn = q.rows.map((row) => row[0]);
      assert.deepEqual(firstColumn, [...firstColumn].sort((a, b) => a - b), "first column ascending");
      // within each group: higher raw score -> no lower norm value
      q.columns.forEach((_, i) => {
        const w = q.rows.map((row) => row[i + 1]).filter((x) => x !== null);
        for (let k = 1; k < w.length; k++) assert.ok(w[k] >= w[k - 1], `${q.columns[i]} monotonic at row ${k}`);
      });
    }
  });
}

// --- Item entry: structure and example values ---------------------------------

for (const file of readdirSync(folder).filter((d) => d.endsWith(".json"))) {
  check(`${file}: item entry complete, example values valid and scorable`, () => {
    const def = load(file);
    const entry = def.raw_score.item_entry;
    assert.ok(entry, "item entry given");
    const plan = itemPlan(def);
    const numbers = plan.items.map((it) => it.number);
    assert.equal(numbers.length, def.raw_score.items, "as many items as in the raw score");
    assert.equal(new Set(numbers).size, numbers.length, "each item number once");
    for (const number of entry.reversed ?? []) assert.ok(numbers.includes(number), `reversed item ${number} exists`);
    for (const sub of [...(entry.subscales ?? []), ...(def.raw_score.scales ?? [])]) {
      for (const number of sub.items) assert.ok(numbers.includes(number), `${sub.id}: item ${number}`);
    }
    for (const b of entry.blocks) if (b.points) assert.equal(b.points.length, b.values[1] - b.values[0] + 1, "one score per entry");
    assert.deepEqual(Object.keys(entry.example).map(Number).sort((a, b) => a - b), [...numbers].sort((a, b) => a - b), "example for every item");
    const w = scoreItems(def, entry.example);
    assert.equal(w.error, undefined, w.error);
    for (const { def: scale } of normedScales(def)) {
      const q = scale.sources.find((x) => x.reference_groups?.includes("total"));
      const e = evaluate(scale, { source: q.id, mode: "items", responses: entry.example, choice: { type: "total" } });
      assert.equal(e.error, undefined, JSON.stringify(e.error));
      assert.ok(["exact", "between"].includes(e.result.status), `example lies in the table (${e.result.status})`);
    }
  });
}

const all = (numbers, value) => Object.fromEntries(numbers.map((number) => [number, String(value)]));
const upTo = (n) => Array.from({ length: n }, (_, i) => i + 1);

check("Item entry LPFS-BF 2.0: sum and subscales self (1–6) and interpersonal (7–12)", () => {
  const def = load("lpfs-bf.json");
  const w = scoreItems(def, def.raw_score.item_entry.example);
  assert.equal(w.sum, 29);
  assert.deepEqual(w.subscales.map((s) => [s.id, s.raw, s.min, s.max]), [["self", 15, 6, 24], ["interpersonal", 14, 6, 24]]);
  assert.equal(scoreItems(def, all(upTo(12), 4)).sum, 48);
});
check("Item entry: invalid, missing, and empty responses", () => {
  const def = load("lpfs-bf.json");
  assert.equal(scoreItems(def, { ...all(upTo(12), 2), 1: "5" }).error, "Ungültige Eingabe bei Item 1 (erlaubt: 1 bis 4).");
  assert.match(scoreItems(def, { ...all(upTo(12), 2), 3: "2,5" }).error, /^Ungültige Eingabe bei Item 3 /);
  const part = scoreItems(def, all(upTo(10), 2));
  assert.match(part.error, /^Es fehlen Antworten bei Item 11, 12\./);
  assert.equal(part.sum, null);
  assert.equal(scoreItems(def, {}).error, "empty");
  const e = evaluate(def, { source: "spitzer2021", mode: "items", responses: all(upTo(10), 2), choice: { type: "total" } });
  assert.match(e.error.items, /Item 11, 12/);
});
check("Item entry SEFP-S: 12 adaptive items reversed, domain means", () => {
  const def = load("sefp-s.json");
  const w = scoreItems(def, all(upTo(80), 1));
  assert.equal(w.sum, 68 * 1 + 12 * 4);
  assert.deepEqual(w.subscales.map((s) => [s.name, s.raw]),
    [["Identität", 1.39], ["Selbststeuerung", 1.43], ["Empathie", 1.56], ["Nähe", 1.45]]);
  assert.equal(scoreItems(def, all(upTo(80), 4)).sum, 68 * 4 + 12 * 1);
  const e = evaluate(def, { source: "common_metric", mode: "items", responses: all(upTo(80), 1), choice: { type: "total" } });
  assert.equal(e.raw, 1.45);
});
check("Item entry SASPD: position of the marked statement 1 to 4 -> 0 to 3 points", () => {
  const def = load("saspd.json");
  assert.equal(scoreItems(def, all(upTo(9), 1)).sum, 0);
  assert.equal(scoreItems(def, all(upTo(9), 4)).sum, 27);
  assert.equal(scoreItems(def, def.raw_score.item_entry.example).sum, 9);
});
check("Item entry PDS-ICD-11: bipolar items 2-1-0-1-2, unipolar 0-1-2-3, sum 0 to 32", () => {
  const def = load("pds-icd11.json");
  assert.equal(scoreItems(def, all(upTo(14), 1)).sum, 20);
  assert.equal(scoreItems(def, all(upTo(14), 3)).sum, 8);
  assert.equal(scoreItems(def, { ...all(upTo(10), 5), ...all([11, 12, 13, 14], 4) }).sum, 32);
  assert.equal(scoreItems(def, { ...all(upTo(14), 2), 11: "5" }).error, "Ungültige Eingabe bei Item 11 (erlaubt: 1 bis 4).");
  const e = evaluate(def, { source: "zimmermann2023_grm", mode: "items", responses: { ...all(upTo(10), 5), ...all([11, 12, 13, 14], 4) }, choice: { type: "total" } });
  assert.equal(e.result.value, 90);
});
check("Item entry RFQ-6 (items 1, 2, 3, 5, 6, 8) and IPO-16: mean from the sum", () => {
  const rfq = load("rfq.json");
  assert.deepEqual(itemPlan(rfq).items.map((it) => it.number), [1, 2, 3, 5, 6, 8]);
  assert.equal(evaluate(rfq, { source: "spitzer2021", mode: "items", responses: all([1, 2, 3, 5, 6, 8], 7), choice: { type: "total" } }).raw, 7);
  const ipo = load("ipo16.json");
  assert.equal(evaluate(ipo, { source: "common_metric", mode: "items", responses: all(upTo(16), 3), choice: { type: "total" } }).raw, 3);
});
check("Interval: one without a type counts as individual, tables without an interval have none", () => {
  const saspd = load("saspd.json");
  assert.equal(intervalSpec(saspd.sources[0]).type, "individual");
  assert.equal(intervalSpec({ interval: { format: "bounds", level: 95, values: [] } }).type, "individual");
  assert.equal(intervalSpec(load("lpfs-bf.json").sources[0]), null);
});

check("Type of point value per set of norms: cumulative, model-based, percentile rank table", () => {
  const type = (file, id) => pointValueType(load(file).sources.find((q) => q.id === id));
  assert.equal(type("lpfs-bf.json", "spitzer2021"), "cumulative");
  assert.equal(type("ipo16.json", "zimmermann2015"), "cumulative");
  assert.equal(type("ipo16.json", "common_metric"), "model");
  assert.equal(type("ipo16.json", "normpipe"), "midpoint");
  assert.equal(type("pds-icd11.json", "zimmermann2023_grm"), "model");
  assert.equal(type("rfq.json", "spitzer2021"), "percentile_rank");
  assert.equal(pointValueType({ score: "T", basis: "distribution", transformation: "linear" }), "linear");
  assert.equal(pointValueType({ score: "T", basis: "bayes", percentile_rank: "midpoint" }), "midpoint");
});

check("Percentile rank from the T score through the normal distribution", () => {
  const near = (a, b) => assert.ok(Math.abs(a - b) < 0.01, `${a} instead of ${b}`);
  near(percentileFromT(50), 50);
  near(percentileFromT(60), 84.13);
  near(percentileFromT(70), 97.72);
  near(percentileFromT(30), 2.28);
  near(percentileFromT(65), 93.32);
});

check("Percentile rank for a result: converted for T tables, from the table for normpipe, none for linear T scores", () => {
  const lpfs = load("lpfs-bf.json");
  const q = lpfs.sources.find((x) => x.id === "spitzer2021");
  const e = lookUp(q, "total", q.rows[10][0]);
  const pr = percentileFor(q, e);
  assert.equal(pr.status, "exact");
  assert.equal(pr.origin, "converted");
  assert.ok(Math.abs(pr.value - percentileFromT(e.value)) < 1e-12);
  assert.deepEqual(percentileFor({ score: "T", basis: "bayes", percentile_rank: "midpoint" }, { status: "exact", value: 50, percentile: 48.2 }),
    { status: "exact", value: 48.2, origin: "table" });
  assert.equal(percentileFor({ score: "T", basis: "distribution", transformation: "linear" }, { status: "exact", value: 60 }), null);
  assert.equal(percentileFor(load("rfq.json").sources[0], { status: "exact", from: 50, to: 50 }), null);
  const b = percentileFor(q, { status: "between", lower: { raw: 1, value: 50 }, upper: { raw: 2, value: 60 } });
  assert.equal(b.status, "between");
  assert.ok(Math.abs(b.from - 50) < 0.01 && Math.abs(b.to - 84.13) < 0.01);
  const a = percentileFor(q, { status: "above", limit: { raw: 9, value: 80 } });
  assert.equal(a.status, "above");
  assert.ok(a.limit > 99.8);
});

// --- Helper functions ---------------------------------------------------------

check("Rounding and reading numbers", () => {
  assert.equal(round(37 / 16, 2), 2.31);
  assert.equal(round(38 / 16, 2), 2.38);
  assert.equal(round(18 / 16, 2), 1.13);
  assert.equal(round(13 / 6, 2), 2.17);
  assert.equal(parseNumber("2,31"), 2.31);
  assert.equal(parseNumber(" 17 "), 17);
  assert.equal(parseNumber(""), null);
  assert.ok(Number.isNaN(parseNumber("2,3,1")));
  assert.deepEqual([band(59), band(60), band(65), band(70)], [null, "mild", "moderate", "severe"]);
  // unipolar scales have no bands below; bipolar scales mirror them at 40, 35, and 30
  assert.deepEqual([band(41, "unipolar"), band(40), band(25)], [null, null, null]);
  assert.deepEqual([40.1, 40, 35, 30, 20, 60].map((x) => band(x, "bipolar")), [null, "mild_low", "moderate_low", "severe_low", "severe_low", "mild"]);
  assert.deepEqual([polarity({}), polarity({ polarity: "bipolar" }), polarity(undefined)], ["unipolar", "bipolar", "unipolar"]);
});

// --- LPFS-BF 2.0 (Spitzer et al., 2021, Table 5) --------------------------------

const lpfs = load("lpfs-bf.json");
check("LPFS-BF: total score 15 -> T 50, 33 -> T 70 (Table 5; the text gives T50 = 15, T70 = 33)", () => {
  const g = { type: "total" };
  assert.equal(result(lpfs, "spitzer2021", "sum", 15, g).result.value, 50);
  assert.equal(result(lpfs, "spitzer2021", "sum", 33, g).result.value, 70);
});
check("LPFS-BF: men 41 -> T 82, women 41 -> T 76 (Table 5)", () => {
  assert.equal(result(lpfs, "spitzer2021", "sum", 41, { type: "gender", gender: "m" }).result.value, 82);
  assert.equal(result(lpfs, "spitzer2021", "sum", 41, { type: "gender", gender: "f" }).result.value, 76);
});
check("LPFS-BF: 39 is missing from the table -> between 38 (T 76) and 40 (T 78)", () => {
  const e = result(lpfs, "spitzer2021", "sum", 39, { type: "total" }).result;
  assert.deepEqual(e, { status: "between", lower: { raw: 38, value: 76 }, upper: { raw: 40, value: 78 } });
});
check("LPFS-BF: 48 -> above the last row (46, T 82)", () => {
  const e = result(lpfs, "spitzer2021", "sum", 48, { type: "total" }).result;
  assert.deepEqual(e, { status: "above", limit: { raw: 46, value: 82 } });
});
check("LPFS-BF: invalid entries", () => {
  assert.match(rawScore(lpfs, { mode: "sum", value: 11 }).error, /zwischen 12 und 48/);
  assert.match(rawScore(lpfs, { mode: "sum", value: 20.5 }).error, /ganze Zahl/);
  assert.equal(rawScore(lpfs, { mode: "sum", value: null }).error, "empty");
  assert.ok(result(lpfs, "spitzer2021", "sum", 20, { type: "gender" }).error.group);
});
check("LPFS-BF by age and gender: women 41–50, 30 -> T 66 (Table 6); men under 21, 12 -> T 40 (Table 7)", () => {
  const f = result(lpfs, "spitzer2021", "sum", 30, { type: "gender_age", gender: "f", age: 45 });
  assert.equal(f.group.id, "f_41_50");
  assert.equal(f.group.n, 218);
  assert.equal(f.result.value, 66);
  const m = result(lpfs, "spitzer2021", "sum", 12, { type: "gender_age", gender: "m", age: 19 });
  assert.equal(m.group.id, "m_under21");
  assert.equal(m.result.value, 40);
});
check("LPFS-BF Tables 6/7: columns end at the highest value of the group (women 41–50: 41 -> T 76; men 61–70: 46 -> T 76)", () => {
  const q = lpfs.sources[0];
  assert.deepEqual(lookUp(q, "f_41_50", 44), { status: "above", limit: { raw: 41, value: 76 } });
  assert.equal(lookUp(q, "m_61_70", 46).value, 76);
  assert.equal(lookUp(q, "f_31_40", 46).value, 75);
  assert.equal(lookUp(q, "f_over70", 35).value, 75);
  assert.equal(lookUp(q, "m_over70", 31).value, 75);
  const sum = (gender) => q.groups.filter((g) => g.gender === gender && g.age).reduce((a, g) => a + g.n, 0);
  assert.equal(sum("f"), 1237);
  assert.equal(sum("m"), 1233);
});
check("LPFS-BF common metric: 40 -> T 69.98 with an interval from SE 0.28 (Table S4)", () => {
  const e = result(lpfs, "common_metric", "sum", 40, { type: "total" }).result;
  assert.equal(e.value, 69.98);
  const q = lpfs.sources.find((x) => x.id === "common_metric");
  const width = 1.96 * q.interval.factor * 0.28;
  assert.ok(Math.abs(e.interval.lower - (69.98 - width)) < 1e-9);
  assert.ok(Math.abs(e.interval.upper - (69.98 + width)) < 1e-9);
});

// --- IPO-16 (Zimmermann et al., 2015, appendix) ---------------------------------

const ipo = load("ipo16.json");
check("IPO-16: women 31–40, mean 3.00 -> T 65 (appendix, Table 1)", () => {
  const e = result(ipo, "zimmermann2015", "mean", 3.0, { type: "gender_age", gender: "f", age: 35 });
  assert.equal(e.group.id, "f_31_40");
  assert.equal(e.result.value, 65);
});
check("IPO-16: sum score 37 = mean 2.31; men 41–65 -> T 59 (Table 2)", () => {
  const e = result(ipo, "zimmermann2015", "sum", 37, { type: "gender_age", gender: "m", age: 50 });
  assert.equal(e.raw, 2.31);
  assert.equal(e.result.value, 59);
});
check("IPO-16: age limits of the groups (20 -> under 21, 76 -> over 75)", () => {
  const q = ipo.sources[0];
  assert.equal(findGroup(q, { type: "gender_age", gender: "f", age: 20 }).group.id, "f_under21");
  assert.equal(findGroup(q, { type: "gender_age", gender: "f", age: 21 }).group.id, "f_21_30");
  assert.equal(findGroup(q, { type: "gender_age", gender: "m", age: 76 }).group.id, "m_over75");
  assert.ok(findGroup(q, { type: "total" }).error, "no total norms");
});
check("IPO-16: rows with gaps for men (men under 21: 3.38 -> T 72, 3.44 -> above)", () => {
  const q = ipo.sources[0];
  assert.equal(lookUp(q, "m_under21", 3.38).value, 72);
  assert.deepEqual(lookUp(q, "m_under21", 3.44), { status: "above", limit: { raw: 3.38, value: 72 } });
  assert.equal(lookUp(q, "m_41_65", 3.5).value, 79);
});
check("IPO-16: a mean above 3.50 lies above the table", () => {
  const e = result(ipo, "zimmermann2015", "mean", 4.2, { type: "gender_age", gender: "f", age: 50 });
  assert.equal(e.result.status, "above");
});

// --- IPO-16: norms from normpipe (norming/ipo16/results) -------------------------

check("IPO-16 normpipe: total sample, mean 2.00 -> T 53.0, percentile rank 61.8, interval 47.0 to 57.9", () => {
  const e = result(ipo, "normpipe", "mean", 2.0, { type: "total" });
  assert.equal(e.group.id, "total");
  assert.equal(e.result.value, 53);
  assert.equal(e.result.percentile, 61.8);
  assert.deepEqual(e.result.interval, { lower: 47, upper: 57.9, level: 95, type: "integrated" });
});
check("IPO-16 normpipe: age groups as published (20 -> 14–20, 21 -> 21–30, 76 -> from 76), sum 58 extrapolated", () => {
  const q = ipo.sources.find((x) => x.id === "normpipe");
  assert.equal(findGroup(q, { type: "gender_age", gender: "f", age: 20 }).group.id, "f_14_20");
  assert.equal(findGroup(q, { type: "gender_age", gender: "f", age: 21 }).group.id, "f_21_30");
  assert.equal(findGroup(q, { type: "gender_age", gender: "m", age: 76 }).group.id, "m_76_x");
  const e = result(ipo, "normpipe", "sum", 58, { type: "gender_age", gender: "f", age: 35 });
  assert.equal(e.grid.raw, 3.625);
  assert.equal(e.result.value, 77.4);
  assert.equal(e.result.extrapolated, true);
});
// The set of norms from normpipe gives the T scores and intervals of the run in
// norming/<folder>/results.
function matchesRun(def, folder) {
  const run = join(root, "norming", folder, "results");
  const info = JSON.parse(readFileSync(join(run, "run_info.json"), "utf8"));
  const source = def.sources.find((x) => x.id === "normpipe");
  assert.ok(source.created_with.includes(info.instrument.configuration_hash.slice(0, 12)), "configuration of the run");
  assert.equal(source.n, info.reference_n);
  assert.equal(info.measurement_engine, "mirt");
  const rows = readFileSync(join(run, "norm_tables.csv"), "utf8").trim().split("\n").map((z) => z.match(/("[^"]*"|[^,]*)(,|$)/g).map((f) => f.replace(/,$/, "").replace(/^"|"$/g, "")));
  const header = rows.shift();
  const column = (name) => header.indexOf(name);
  const value = (row, name) => (column(name) >= 0 ? row[column(name)] : "");
  const round1 = (x) => Math.floor(Number(x) * 10 + 0.5 + 1e-9) / 10;
  // group id of a cell: total, gender, age group, or gender and age group
  const cell = (row) => {
    if (value(row, "cell") === "overall") return "total";
    const gender = value(row, "gender");
    const age = value(row, "age_group");
    if (!age || age === "NA") return gender;
    const [from, to] = age.replace(/[[\]()]/g, "").split(",");
    const part = `${from}_${to === "Inf" ? "x" : Number(to) - 1}`;
    return gender ? `${gender}_${part}` : `a_${part}`;
  };
  let count = 0;
  let expected = 0;
  for (const { def: scale } of normedScales(def)) {
    const q = scale.sources.find((x) => x.id === "normpipe");
    for (const row of rows) {
      if (row.length < header.length || value(row, "scale") !== q.normpipe.scale) continue;
      const id = cell(row);
      const i = q.rows.findIndex((r) => Math.abs(r[0] - Number(row[column("raw")])) < 1e-6);
      const j = q.columns.indexOf(id);
      assert.ok(i >= 0 && j >= 0, `${id}, ${row[column("raw")]}`);
      assert.equal(q.rows[i][j + 1], round1(row[column("T")]), `T ${id} ${row[column("raw")]}`);
      assert.deepEqual(q.interval.values[i][j], [round1(row[column("T_int_lo")]), round1(row[column("T_int_hi")])], `interval ${id} ${row[column("raw")]}`);
      count++;
    }
    expected += q.rows.length * q.columns.length;
  }
  assert.equal(count, expected);
}
check("IPO-16 normpipe: the calculator matches norm_tables.csv and run_info.json of the run", () => matchesRun(ipo, "ipo16"));

// --- LPFS-BF 2.0: norms from normpipe (norming/lpfs-bf/results) ----------------------

check("LPFS-BF normpipe: total sample, sum 15 -> T 48.5, percentile rank 44, interval 44.7 to 53.8", () => {
  const e = result(lpfs, "normpipe", "sum", 15, { type: "total" });
  assert.equal(e.group.id, "total");
  assert.equal(e.result.value, 48.5);
  assert.equal(e.result.percentile, 44);
  assert.deepEqual(e.result.interval, { lower: 44.7, upper: 53.8, level: 95, type: "integrated" });
});
check("LPFS-BF normpipe: age groups as published (20 -> 14–20, 21 -> 21–30, 71 -> from 71), no norms by gender alone", () => {
  const q = lpfs.sources.find((x) => x.id === "normpipe");
  assert.equal(findGroup(q, { type: "gender_age", gender: "f", age: 20 }).group.id, "f_14_20");
  assert.equal(findGroup(q, { type: "gender_age", gender: "m", age: 21 }).group.id, "m_21_30");
  assert.equal(findGroup(q, { type: "gender_age", gender: "m", age: 71 }).group.id, "m_71_x");
  assert.deepEqual(q.reference_groups, ["total", "gender_age"]);
  const e = result(lpfs, "normpipe", "sum", 40, { type: "gender_age", gender: "f", age: 18 });
  assert.equal(e.result.value, 80.6);
  assert.equal(e.result.extrapolated, true);
});
check("LPFS-BF normpipe: the calculator matches norm_tables.csv and run_info.json of the run", () => matchesRun(lpfs, "lpfs-bf"));

// --- CAMSQ: norms from normpipe (norming/camsq/results), two scales from one item entry ---

const camsq = load("camsq.json");
const [camsqSelf, camsqOther] = normedScales(camsq).map((x) => x.def);

check("CAMSQ: two normed scales from one item entry, Self-Certainty items 1, 4, 5, 7, 9, 11, 13, 14, 16, 20", () => {
  assert.deepEqual(normedScales(camsq).map((x) => x.id), ["self", "other"]);
  assert.deepEqual(camsqSelf.raw_score.item_numbers, [1, 4, 5, 7, 9, 11, 13, 14, 16, 20]);
  assert.deepEqual(camsqOther.raw_score.item_numbers, [2, 3, 6, 8, 10, 12, 15, 17, 18, 19]);
  assert.equal(camsqSelf.raw_score.items, 10);
  // high and low certainty can both stand out: both scales are bipolar
  assert.deepEqual([polarity(camsqSelf.raw_score), polarity(camsqOther.raw_score)], ["bipolar", "bipolar"]);
  const example = camsq.raw_score.item_entry.example;
  assert.equal(scoreItems(camsqSelf, example).sum, 53);
  assert.equal(scoreItems(camsqOther, example).sum, 43);
  assert.equal(evaluate(camsqSelf, { source: "normpipe", mode: "items", responses: example, choice: { type: "total" } }).raw, 5.3);
  assert.equal(evaluate(camsqOther, { source: "normpipe", mode: "items", responses: example, choice: { type: "total" } }).raw, 4.3);
  // all 20 items are needed, also for one scale
  const missing = scoreItems(camsqSelf, { ...example, 2: "" });
  assert.match(missing.error, /^Es fehlen Antworten bei Item 2\./);
});
check("CAMSQ normpipe: mean 5.0 in the total sample -> Self T 47.3 [41.4, 52.5], Other T 53.8 [47.5, 58.3]", () => {
  const self = result(camsqSelf, "normpipe", "mean", 5.0, { type: "total" });
  assert.equal(self.result.value, 47.3);
  assert.deepEqual(self.result.interval, { lower: 41.4, upper: 52.5, level: 95, type: "integrated" });
  assert.equal(self.group.n_eff, 667);
  const other = result(camsqOther, "normpipe", "mean", 5.0, { type: "total" });
  assert.equal(other.result.value, 53.8);
  assert.deepEqual(other.result.interval, { lower: 47.5, upper: 58.3, level: 95, type: "integrated" });
  assert.equal(other.group.n_eff, 670);
});
check("CAMSQ normpipe: age groups 18–24 to 65–70, no norms by gender, Self 5.0 -> T 51.9 (20 years) and 41.6 (66 years)", () => {
  const q = camsq.sources.find((x) => x.id === "normpipe");
  assert.deepEqual(q.reference_groups, ["total", "age"]);
  assert.deepEqual(q.columns, ["total", "a_18_24", "a_25_34", "a_35_44", "a_45_54", "a_55_64", "a_65_70"]);
  assert.equal(result(camsqSelf, "normpipe", "mean", 5.0, { type: "age", age: 20 }).result.value, 51.9);
  assert.equal(result(camsqSelf, "normpipe", "mean", 5.0, { type: "age", age: 66 }).result.value, 41.6);
  assert.match(result(camsqSelf, "normpipe", "mean", 5.0, { type: "age", age: 71 }).error.group, /keine Normgruppe/);
  assert.equal(result(camsqOther, "normpipe", "mean", 7.0, { type: "total" }).result.extrapolated, true);
});
check("CAMSQ normpipe: the calculator matches norm_tables.csv and run_info.json of the run, both scales", () => matchesRun(camsq, "camsq"));

// --- RFQ-6 (Spitzer et al., 2021, Table 4) ----------------------------------------

const rfq = load("rfq.json");
check("RFQ-6: total 2.17 -> percentile rank 50 (Table 4)", () => {
  assert.deepEqual(result(rfq, "spitzer2021", "mean", 2.17, { type: "total" }).result, { status: "exact", from: 50, to: 50 });
});
check("RFQ-6: sum 13 (= 2.17) as mean 2.17", () => {
  const e = result(rfq, "spitzer2021", "sum", 13, { type: "total" });
  assert.equal(e.raw, 2.17);
  assert.equal(e.result.from, 50);
});
check("RFQ-6: 1.00 -> percentile rank 5 to 15 (tie)", () => {
  assert.deepEqual(result(rfq, "spitzer2021", "mean", 1, { type: "total" }).result, { status: "exact", from: 5, to: 15 });
});
check("RFQ-6: men 2.50 -> between PR 60 and 65; 5.00 -> above PR 95", () => {
  const m = { type: "gender", gender: "m" };
  assert.deepEqual(result(rfq, "spitzer2021", "mean", 2.5, m).result, { status: "between", from: 60, to: 65 });
  assert.deepEqual(result(rfq, "spitzer2021", "mean", 5, m).result, { status: "above", limit: 95 });
});

// --- Common metric (Zimmermann et al., 2020, Table S4) ----------------------------

const sefp = load("sefp-s.json");
const saspd = load("saspd.json");
const total = { type: "total" };
check("Common metric: number of rows per instrument as in Table S4", () => {
  const rows = (d) => d.sources.find((q) => q.id === "common_metric").rows.length;
  assert.deepEqual([rows(ipo), rows(lpfs), rows(sefp), rows(saspd)], [65, 37, 241, 28]);
});
check("Common metric: anchor values from the article text lie at T 50 and T 70 (IPO 1.69/3.56; LPFS-BF 17/40; SEFP-S 1.66/2.90; SASPD 4/15)", () => {
  const near = (def, mode, value, tScore) => {
    const w = result(def, "common_metric", mode, value, total).result.value;
    assert.ok(Math.abs(w - tScore) < 1.5, `${def.instrument} ${value}: ${w}`);
  };
  near(ipo, "mean", 1.69, 50); near(ipo, "mean", 3.56, 70);
  near(lpfs, "sum", 17, 50); near(lpfs, "sum", 40, 70);
  near(sefp, "mean", 1.66, 50); near(sefp, "mean", 2.9, 70);
  near(saspd, "sum", 4, 50); near(saspd, "sum", 15, 70);
});
check("Common metric: IPO-16 3.56 -> T 69.67; SASPD 15 -> T 69.60 (Table S4)", () => {
  assert.equal(result(ipo, "common_metric", "mean", 3.56, total).result.value, 69.67);
  assert.equal(result(saspd, "common_metric", "sum", 15, total).result.value, 69.6);
});
check("Common metric: grid matching (IPO-16 sum 58 = 3.625, in S4 as 3.62; SEFP-S 1.03 = sum 82 -> row 1.02)", () => {
  const a = result(ipo, "common_metric", "sum", 58, total);
  assert.equal(a.grid.raw, 3.62);
  assert.equal(a.result.value, 70.3);
  const b = result(ipo, "common_metric", "mean", 3.63, total);
  assert.equal(b.result.value, 70.3);
  const c = result(sefp, "common_metric", "mean", 1.03, total);
  assert.equal(c.grid.sum, 82);
  assert.equal(c.result.value, 23.07);
  // The published IPO norm table, by contrast, rounds half up (2.375 -> 2.38)
  assert.equal(result(ipo, "zimmermann2015", "sum", 38, { type: "gender_age", gender: "f", age: 50 }).raw, 2.38);
});

// --- PDS-ICD-11 (Zimmermann et al., 2023, Table S6) -------------------------------

const pds = load("pds-icd11.json");
check("PDS-ICD-11 descriptive: total 10 -> T 61; 61–74 years, 13 -> T 70 (Tdes)", () => {
  assert.equal(result(pds, "zimmermann2023_descriptive", "sum", 10, total).result.value, 61);
  const e = result(pds, "zimmermann2023_descriptive", "sum", 13, { type: "age", age: 70 });
  assert.equal(e.group.id, "a_61_74");
  assert.equal(e.result.value, 70);
});
check("PDS-ICD-11 descriptive: 31–40 years end at 19 (T 76); without an age or above 74 no group", () => {
  assert.deepEqual(result(pds, "zimmermann2023_descriptive", "sum", 20, { type: "age", age: 35 }).result,
    { status: "above", limit: { raw: 19, value: 76 } });
  assert.equal(result(pds, "zimmermann2023_descriptive", "sum", 20, { type: "age" }).error.group, "age");
  assert.match(result(pds, "zimmermann2023_descriptive", "sum", 20, { type: "age", age: 80 }).error.group, /18 bis 74/);
  assert.equal(result(pds, "zimmermann2023_descriptive", "sum", 20, { type: "age", age: 40, gender: "" }).group.id, "a_31_40");
});
check("PDS-ICD-11 model-based: 0 -> T 36 [24, 49], 18 -> T 70 [63, 76], 32 -> T 90 [81, 100] (TGRM)", () => {
  const at = (w) => result(pds, "zimmermann2023_grm", "sum", w, total).result;
  assert.deepEqual(at(0), { status: "exact", raw: 0, value: 36, interval: { lower: 24, upper: 49, level: 95, type: "individual" } });
  assert.deepEqual(at(18).interval, { lower: 63, upper: 76, level: 95, type: "individual" });
  assert.equal(at(32).value, 90);
  assert.match(result(pds, "zimmermann2023_grm", "sum", 33, total).error.value, /zwischen 0 und 32/);
});

console.log(`\n${n} checks passed.`);
