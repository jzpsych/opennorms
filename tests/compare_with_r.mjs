// compare_with_r.mjs
// Compares the JavaScript scoring (js/pid5-core.js) with reference cases that
// tests/reference_from_r.R generates with the original script pid5_platform.R.
//
// Since the revised norms (calculator 2.0.0: ages 20 to 85, midpoint
// percentile ranks, own intervals by year of age), the formr platform and its
// script hold the norms of the submitted version. Compared are therefore the
// scoring (items, sums, means, flags for missing items) and the choice of the
// reference group, not the norm values; these are checked in tests/unit.mjs
// against the source tables and on import by tools/prepare_pid5_norms.py.
//
//   Rscript tests/reference_from_r.R         # writes tests/reference_cases.json
//   node tests/compare_with_r.mjs            # compares, exit code 1 on deviations
//   node tests/compare_with_r.mjs other_file.json

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { evaluate, cellNormsFrom, ageNormsFrom } from "../js/pid5-core.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const data = join(root, "data", "pid5");
const file = process.argv[2] || join(root, "tests", "reference_cases.json");
const def = JSON.parse(readFileSync(join(data, "scales.json"), "utf8"));
const ref = JSON.parse(readFileSync(file, "utf8"));

const cache = new Map();
function normsFor(version, withAge) {
  if (!cache.has(version)) {
    cache.set(version, {
      cells: cellNormsFrom(readFileSync(join(data, "norms", `norms_${version}.csv`), "utf8")),
      age: ageNormsFrom(JSON.parse(readFileSync(join(data, "norms", `age_${version}.json`), "utf8"))),
    });
  }
  const n = cache.get(version);
  return { cells: n.cells, age: withAge ? n.age : null };
}

// R column names (pid5_<k>, values 1..4 as in formr) -> positions on the form
function responsesFromR(version, items) {
  const order = def.instruments[version].form_order;
  const pos = new Map(order.map((internal, i) => [internal, i + 1]));
  const out = {};
  for (const [name, value] of Object.entries(items || {})) {
    const k = Number(name.replace("pid5_", ""));
    if (value !== null && value !== undefined) out[pos.get(k)] = value;
  }
  return out;
}

const TOL = 1e-9;
const equal = (a, b) => {
  const emptyA = a === null || a === undefined || (typeof a === "number" && Number.isNaN(a));
  const emptyB = b === null || b === undefined || (typeof b === "number" && Number.isNaN(b));
  if (emptyA || emptyB) return emptyA && emptyB;
  if (typeof a === "number" && typeof b === "number") return Math.abs(a - b) <= TOL * Math.max(1, Math.abs(b));
  return a === b;
};

const FIELDS = ["n_items", "n_answered", "sum", "raw", "flag_missing", "flag_none"];

let checked = 0;
let errors = 0;
const messages = [];

for (const c of ref.cases) {
  const mode = c.mode === "items" ? "items" : "sums";
  const input = {
    version: c.version, mode, frame: c.frame, gender: c.gender ?? "",
    age: c.age ?? null, coding: c.coding ?? 0,
  };
  if (mode === "items") { input.responses = responsesFromR(c.version, c.items); input.coding = 1; }
  else { input.sums = c.sums || {}; input.missing = c.missing || {}; }
  const norms = normsFor(c.version, c.frame === "age");
  const js = evaluate(def, input, norms);
  const r = c.expected;

  const rf = r.frame;
  for (const k of ["frame", "gender"]) {
    if (!equal(js.frame[k], rf[k] ?? null)) {
      errors++;
      messages.push(`Case ${c.id}: reference group ${k}: JS ${js.frame[k]} / R ${rf[k]}`);
    }
  }

  const groups = [["domains", js.domains, r.domains], ["total", [js.total], [r.total]],
    ["facets", js.facets, r.facets]];
  for (const [name, jsRows, rRows] of groups) {
    if (!rRows || rRows.length === 0) {
      if (jsRows && jsRows.length) { errors++; messages.push(`Case ${c.id}: ${name} only in JS`); }
      continue;
    }
    for (const rr of rRows) {
      const jr = (jsRows || []).find((x) => x.scale === rr.scale);
      checked++;
      if (!jr) { errors++; messages.push(`Case ${c.id}: ${name}/${rr.scale} missing in JS`); continue; }
      const deviating = FIELDS.filter((f) => !equal(jr[f], rr[f] ?? null));
      if (deviating.length === 0) continue;
      errors++;
      messages.push(`Case ${c.id} (${c.version}, ${mode}, ${js.frame.frame}): ${name}/${rr.scale}: ` +
        deviating.map((f) => `${f} JS ${jr[f]} / R ${rr[f]}`).join("; "));
    }
  }
}

console.log(`Reference: ${ref.created_with || file}`);
console.log(`${ref.cases.length} cases, ${checked} scale rows checked.`);
console.log(`Deviations: ${errors}.`);
for (const m of messages.slice(0, 40)) console.log("  " + m);
if (messages.length > 40) console.log(`  ... and ${messages.length - 40} more`);
process.exit(errors ? 1 : 0);
