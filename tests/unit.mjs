// unit.mjs – quick checks of the PID-5 calculator core without R:  node tests/unit.mjs
// The expected values come directly from the norm tables (line numbers given).

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { evaluate, cellNormsFrom, ageNormsFrom, meanR, roundR1, parseCSV } from "../js/pid5-core.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (...p) => readFileSync(join(root, "data", "pid5", ...p), "utf8");
const def = JSON.parse(read("scales.json"));
const norms = (version, withAge = false) => ({
  cells: cellNormsFrom(read("norms", `norms_${version}.csv`)),
  age: withAge ? ageNormsFrom(JSON.parse(read("norms", `age_${version}.json`))) : null,
});
const row = (result, scale) => [...result.domains, result.total, ...(result.facets || [])].find((r) => r.scale === scale);

let n = 0;
function check(name, f) {
  f();
  n++;
  console.log("ok  " + name);
}

check("Mean as in R (correctly rounded)", () => {
  assert.equal(meanR([0.1, 0.2, 0.3]), 0.2);
  assert.equal(meanR([2 / 7, 5 / 9, 1 / 3]), 0.3915343915343915);
  assert.equal(meanR([1 / 3, 2 / 3, 1]), 0.6666666666666666);
});

check("Rounding to one decimal as in R", () => {
  assert.equal(roundR1(54.1 - (53.6 - 47.6)), 48.1);
  assert.equal(roundR1(0.25), 0.2);
  assert.equal(roundR1(0.35), 0.3); // 0.35 is just below 0.35 in binary
});

check("CSV with quotation marks", () => {
  const rows = parseCSV('a,b\n1,"[18,35)"\n');
  assert.equal(rows[0].b, "[18,35)");
});

check("PID-5-BF, sums 0..3: antagonism 1 -> T 51.1 (norms_bf.csv line 3)", () => {
  const e = evaluate(def, { version: "bf", mode: "sums", coding: 0, frame: "overall",
    sums: { negative_affectivity: 0, detachment: 0, antagonism: 1, disinhibition: 0, psychoticism: 0 } }, norms("bf"));
  const r = row(e, "antagonism");
  assert.equal(r.raw, 0.2);
  assert.deepEqual([r.T, r.T_lo, r.T_hi, r.pctl], [51.1, 47, 59.7, 0.5419]);
});

check("PID-5-BF, sums 1..4, women 18–34: negative affectivity 12 -> T 54.8 (line 457)", () => {
  const e = evaluate(def, { version: "bf", mode: "sums", coding: 1, frame: "cell", gender: "f", age: 25,
    sums: { negative_affectivity: 12, detachment: 5, antagonism: 5, disinhibition: 5, psychoticism: 5 } }, norms("bf"));
  const r = row(e, "negative_affectivity");
  assert.equal(r.raw, 1.4);
  assert.deepEqual([r.T, r.T_lo, r.T_hi], [54.8, 43.6, 64]);
  assert.equal(e.frame.age_group, "[18,35)");
});

check("PID-5 items: reverse keying (items 30 and 155) and anhedonia 1.0 -> T 52.8 (norms_full.csv line 13555)", () => {
  const responses = {};
  for (const k of [1, 23, 26, 124, 157, 189]) responses[k] = 1;
  for (const k of [30, 155]) responses[k] = 2; // reverse keyed: 3 - 2 = 1
  const e = evaluate(def, { version: "full", mode: "items", coding: 0, frame: "overall", responses }, norms("full"));
  const r = row(e, "anhedonia");
  assert.equal(r.n_answered, 8);
  assert.equal(r.raw, 1);
  assert.equal(r.T, 52.8);
  assert.equal(row(e, "withdrawal").flag_none, true);
});

check("PID-5 sums: total score 0.5 for men aged 65 and older -> T 41.2 (line 22170)", () => {
  const sums = {};
  let rest = 110;
  for (const [facet, items] of Object.entries(def.instruments.full.facets)) {
    sums[facet] = Math.floor(items.length / 2);
    rest -= sums[facet];
  }
  for (const [facet, items] of Object.entries(def.instruments.full.facets)) {
    if (rest > 0 && items.length % 2 === 1) { sums[facet] += 1; rest--; }
  }
  const e = evaluate(def, { version: "full", mode: "sums", coding: 0, frame: "cell", gender: "m", age: 70, sums },
    norms("full"));
  assert.equal(e.total.raw, 0.5);
  assert.equal(e.total.T, 41.2);
});

check("Age-specific norms with transferred interval (women, 30 years)", () => {
  const e = evaluate(def, { version: "bf", mode: "sums", coding: 0, frame: "age", gender: "f", age: 30,
    sums: { negative_affectivity: 0, detachment: 0, antagonism: 2, disinhibition: 0, psychoticism: 0 } }, norms("bf", true));
  const r = row(e, "antagonism");
  assert.deepEqual([r.T, r.T_lo, r.T_hi, r.approx], [54.1, 48.1, 62.3, true]);
});

check("Ages above 85 use the norms for 85 years", () => {
  const e = evaluate(def, { version: "bf", mode: "sums", coding: 0, frame: "age", gender: "f", age: 110,
    sums: { negative_affectivity: 0, detachment: 0, antagonism: 2, disinhibition: 0, psychoticism: 0 } }, norms("bf", true));
  const r = row(e, "antagonism");
  assert.deepEqual([r.T, r.T_lo, r.T_hi], [59.6, 51.5, 67.6]);
});

check("Fallback to the total population for diverse gender or missing age", () => {
  const s = { negative_affectivity: 0, detachment: 0, antagonism: 1, disinhibition: 0, psychoticism: 0 };
  const e1 = evaluate(def, { version: "bf", mode: "sums", frame: "cell", gender: "d", age: 40, sums: s }, norms("bf"));
  assert.equal(e1.frame.frame, "overall");
  assert.deepEqual(e1.frame.notes, ["frame_fallback_gender"]);
  const e2 = evaluate(def, { version: "bf", mode: "sums", frame: "age", gender: "f", age: null, sums: s }, norms("bf", true));
  assert.deepEqual(e2.frame.notes, ["frame_fallback_age"]);
});

check("Missing items: flagged below 80 %", () => {
  const e = evaluate(def, { version: "bf", mode: "sums", coding: 0, frame: "overall",
    sums: { negative_affectivity: 3, detachment: 0, antagonism: 0, disinhibition: 0, psychoticism: 0 },
    missing: { negative_affectivity: 2 } }, norms("bf"));
  const r = row(e, "negative_affectivity");
  assert.equal(r.n_answered, 3);
  assert.equal(r.raw, 1);
  assert.equal(r.flag_missing, true);
});

console.log(`\n${n} checks passed.`);
