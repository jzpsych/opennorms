// normpipe.mjs – import of normpipe norm tables:  node tests/normpipe.mjs
// Converts the synthetic test data in tests/fixtures/normpipe/ with
// tools/import_normpipe.py and evaluates them with the calculator core; the
// folder scales/ holds an instrument with two normed scales from one item
// entry. Requires python3.

import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import { evaluate, intervalSpec, pointValueType, percentileFor, normedScales } from "../js/norms-core.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const fixtures = join(root, "tests", "fixtures", "normpipe");
const tool = join(root, "tools", "import_normpipe.py");

let n = 0;
function check(name, f) {
  f();
  n++;
  console.log("ok  " + name);
}

function convert(...extra) {
  const args = [tool, join(fixtures, "norm_tables.csv"), join(fixtures, "run_info.json"),
    "--instrument", join(fixtures, "instrument.json"), "--id", "normpipe", "--citation", "Test data",
    "--version", "short", ...extra];
  return spawnSync("python3", args, { encoding: "utf8" });
}

const run = convert("--scale", "total");
assert.equal(run.status, 0, run.stderr);
const source = JSON.parse(run.stdout);
const def = { ...JSON.parse(readFileSync(join(fixtures, "instrument.json"), "utf8")), sources: [source] };
const evaluateSum = (value, choice, d = def) => evaluate(d, { source: "normpipe", mode: "sum", value, choice });
const withInterval = (type) => {
  const r = convert("--scale", "total", "--interval", type);
  assert.equal(r.status, 0, r.stderr);
  return { ...def, sources: [JSON.parse(r.stdout)] };
};
const woman25 = { type: "gender_age", gender: "f", age: 25 };

check("Groups: total norms first, gender × age in whole years, effective n", () => {
  assert.deepEqual(source.reference_groups, ["total", "gender_age"]);
  assert.deepEqual(source.columns, ["total", "f_18_39", "f_40_x", "m_18_39", "m_40_x"]);
  assert.deepEqual(source.groups[1], { id: "f_18_39", name: "Frauen, 18–39 Jahre", name_en: "Women, 18–39 years", gender: "f", age: [18, 39], n_eff: 210 });
  assert.deepEqual(source.groups[2].age, [40, null]);
  assert.equal(source.groups[2].name, "Frauen, ab 40 Jahre");
  assert.equal(source.groups[2].name_en, "Women, 40 years and older");
  assert.equal(source.groups[0].name_en, "Total sample");
});

check("Raw scores shifted to the coding of the instrument (normpipe 0 to 9 -> 3 to 12)", () => {
  assert.deepEqual(source.rows.map((row) => row[0]), [3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  assert.equal(source.normpipe.shift, 3);
});

check("Header data: Bayesian basis, midpoint percentile rank, N, and origin", () => {
  assert.equal(source.basis, "bayes");
  assert.equal(source.percentile_rank, "midpoint");
  assert.equal(source.n, 800);
  assert.equal(source.sample, "Normstichprobe, N = 800");
  assert.match(source.created_with, /^normpipe 1\.0\.0 \(https:\/\/github\.com\/jzpsych\/normpipe\), Ausgabeformat 1, Konfiguration 0123456789ab/);
  assert.equal(pointValueType(source), "midpoint");
});

check("English version: every displayed text also as field_en, texts of your own only in pairs", () => {
  assert.equal(source.title_en, "Norms computed with normpipe");
  assert.equal(source.sample_en, "Norm sample, N = 800");
  assert.match(source.method_en, /^Bayesian norms computed with normpipe/);
  assert.match(source.created_with_en, /, output format 1, configuration 0123456789ab/);
  assert.match(source.interval.explanation_en, /^normpipe mixes the posterior distributions/);
  const half = convert("--scale", "total", "--sample", "Online-Panel, N = 800");
  assert.equal(half.status, 1);
  assert.match(half.stderr, /--sample and --sample-en belong together/);
  const pair = convert("--scale", "total", "--sample", "Online-Panel, N = 800", "--sample-en", "Online panel, N = 800");
  assert.equal(pair.status, 0, pair.stderr);
  assert.equal(JSON.parse(pair.stdout).sample_en, "Online panel, N = 800");
});

check("One interval per set of norms: integrated by default, no norm band, no list of interval types", () => {
  assert.equal(intervalSpec(source).type, "integrated");
  assert.equal(source.interval.per_column, true);
  assert.equal(source.intervals, undefined);
  assert.equal(source.interval_default, undefined);
});

check("Woman, 25 years, sum 7: T 50 with integrated interval [42.6, 57.9] and percentile rank 50 from the table", () => {
  const e = evaluateSum(7, woman25);
  assert.equal(e.group.id, "f_18_39");
  assert.equal(e.result.status, "exact");
  assert.equal(e.result.value, 50);
  assert.deepEqual(e.result.interval, { lower: 42.6, upper: 57.9, level: 95, type: "integrated" });
  assert.equal(e.result.percentile, 50);
  assert.deepEqual(percentileFor(source, e.result), { status: "exact", value: 50, origin: "table" });
  assert.equal(e.result.extrapolated, undefined);
});

check("--interval individual takes over T_cond [43, 57.5], --interval none only point values", () => {
  assert.deepEqual(evaluateSum(7, woman25, withInterval("individual")).result.interval, { lower: 43, upper: 57.5, level: 95, type: "individual" });
  const without = withInterval("none");
  assert.equal(without.sources[0].interval, undefined);
  const e = evaluateSum(7, woman25, without).result;
  assert.equal(e.value, 50);
  assert.equal(e.interval, undefined);
});

check("Intervals per reference group: man, 70 years, sum 7 -> T 55 [47.6, 62.9]; total norms -> T 52.5", () => {
  const m = evaluateSum(7, { type: "gender_age", gender: "m", age: 70 });
  assert.equal(m.group.id, "m_40_x");
  assert.equal(m.result.value, 55);
  assert.deepEqual(m.result.interval, { lower: 47.6, upper: 62.9, level: 95, type: "integrated" });
  assert.equal(evaluateSum(7, { type: "total" }).result.value, 52.5);
});

check("Extrapolation flag from normpipe at the ends; no group below 18 years", () => {
  assert.equal(evaluateSum(3, woman25).result.extrapolated, true);
  assert.equal(evaluateSum(12, woman25).result.extrapolated, true);
  assert.match(evaluateSum(7, { type: "gender_age", gender: "f", age: 17 }).error.group, /keine Normgruppe/);
});

check("Errors: unknown scale, raw score range that does not match", () => {
  const a = convert("--scale", "doesnotexist");
  assert.equal(a.status, 1);
  assert.match(a.stderr, /Available: short\/other, short\/total/);
  const b = convert("--scale", "other");
  assert.equal(b.status, 1);
  assert.match(b.stderr, /Raw score range does not match: normpipe 0 to 3, instrument 3 to 12/);
});

// --- Several normed scales from one item entry (fixtures/normpipe/scales) ------

const scalesFolder = join(fixtures, "scales");
const scalesFile = join(scalesFolder, "instrument.json");
function convertScales(instrument, ...extra) {
  const args = [tool, join(scalesFolder, "norm_tables.csv"), join(fixtures, "run_info.json"),
    "--instrument", instrument, "--id", "normpipe", "--citation", "Test data", "--version", "short", ...extra];
  return spawnSync("python3", args, { encoding: "utf8" });
}
const both = convertScales(scalesFile, "--scale", "a", "--scale", "b");
assert.equal(both.status, 0, both.stderr);
const multi = JSON.parse(both.stdout);
const multiDef = { ...JSON.parse(readFileSync(scalesFile, "utf8")), sources: [multi] };

check("Several scales: one call imports all, tables per scale, description and reference groups shared", () => {
  assert.deepEqual(Object.keys(multi.scales), ["a", "b"]);
  assert.deepEqual(multi.reference_groups, ["total", "age"]);
  assert.deepEqual(multi.columns, ["total", "a_18_39", "a_40_x"]);
  assert.deepEqual(multi.groups[1], { id: "a_18_39", name: "18–39 Jahre", name_en: "18–39 years", age: [18, 39] });
  assert.equal(multi.groups[2].name, "ab 40 Jahre");
  assert.equal(multi.rows, undefined);
  assert.equal(multi.interval.type, "integrated");
  assert.equal(multi.interval.values, undefined);
  assert.equal(multi.scales.a.interval.values.length, 7);
  assert.deepEqual(multi.scales.a.rows.map((row) => row[0]), [1, 1.5, 2, 2.5, 3, 3.5, 4]);
  assert.deepEqual(multi.scales.a.normpipe, { version: "short", scale: "a", shift: 1 });
  assert.deepEqual(multi.scales.b.n_eff, { total: 792, a_18_39: 401, a_40_x: 391 });
  assert.equal(multi.scales.b.extrapolated, undefined);
  assert.equal(multi.matching, "grid");
  assert.equal(multi.normpipe, undefined);
});

check("Several scales: each scale with its items, its table, and its effective n (mean 2.5 -> T 50, mean 3.5 -> T 60)", () => {
  const [a, b] = normedScales(multiDef);
  const responses = { 1: "2", 2: "3", 3: "3", 4: "4" };
  const choice = { type: "age", age: 30 };
  const ea = evaluate(a.def, { source: "normpipe", mode: "items", responses, choice });
  assert.equal(ea.raw, 2.5);
  assert.equal(ea.result.value, 50);
  assert.deepEqual(ea.result.interval, { lower: 42, upper: 58, level: 95, type: "integrated" });
  assert.equal(ea.group.n_eff, 400);
  const eb = evaluate(b.def, { source: "normpipe", mode: "items", responses, choice });
  assert.equal(eb.raw, 3.5);
  assert.equal(eb.result.value, 60);
  assert.equal(eb.group.n_eff, 401);
  assert.equal(evaluate(a.def, { source: "normpipe", mode: "mean", value: 1, choice: { type: "total" } }).result.extrapolated, true);
  assert.equal(evaluate(b.def, { source: "normpipe", mode: "sum", value: 7, choice: { type: "total" } }).raw, 3.5);
});

check("Several scales: all scales in one call, with the same reference groups; one normed score takes --scale once", () => {
  const one = convertScales(scalesFile, "--scale", "a");
  assert.equal(one.status, 1);
  assert.match(one.stderr, /has the scales a, b; import all of them together \(--scale a --scale b\)/);
  const twice = convert("--scale", "total", "--scale", "other");
  assert.equal(twice.status, 1);
  assert.match(twice.stderr, /one normed score: give --scale once/);
  // total (total sample and gender × age) and other (total sample only) of the first test data
  const file = join(mkdtempSync(join(tmpdir(), "normpipe-")), "instrument.json");
  writeFileSync(file, JSON.stringify({
    format_version: 3, instrument: "TEST-4", name: "Test", sources: [],
    raw_score: { type: "sum", items: 4, item_min: 1, item_max: 4, decimals: 0, scales: [
      { id: "total", label: "A", label_en: "A", items: [1, 2, 3], explanation: "A", explanation_en: "A" },
      { id: "other", label: "B", label_en: "B", items: [4], explanation: "B", explanation_en: "B" }] },
  }));
  const args = [tool, join(fixtures, "norm_tables.csv"), join(fixtures, "run_info.json"), "--instrument", file,
    "--id", "normpipe", "--citation", "Test data", "--version", "short", "--scale", "total", "--scale", "other"];
  const different = spawnSync("python3", args, { encoding: "utf8" });
  assert.equal(different.status, 1);
  assert.match(different.stderr, /The scales have different reference groups/);
});

console.log(`\n${n} checks passed.`);
