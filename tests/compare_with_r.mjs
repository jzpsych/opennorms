// compare_with_r.mjs
// Compares the JavaScript scoring (js/pid5-core.js) with reference cases that
// tests/reference_from_r.R generates with the original script pid5_platform.R.
//
//   Rscript tests/reference_from_r.R         # writes tests/reference_cases.json
//   node tests/compare_with_r.mjs            # compares, exit code 1 on deviations
//   node tests/compare_with_r.mjs other_file.json
//
// Borderline cases: if a raw score (only possible with missing items) lies exactly
// between two rows of the norm table, rounding details decide which row is chosen,
// in R even depending on the processor architecture. Such cases are reported
// separately and do not count as errors.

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

// Is the raw score a borderline case between two norm rows?
function isBorderline(norms, row, frame) {
  if (row.raw === null || row.raw === undefined) return false;
  let grid = null;
  if (frame.frame === "age") {
    const s = norms.age && norms.age.scales[`${row.level}|${row.scale}`];
    grid = s ? s.raw : null;
  } else {
    const d = norms.cells.index.get([row.level, row.scale, frame.gender, frame.age_group].join("|"));
    grid = d ? d.raw : null;
  }
  if (!grid) return false;
  const distances = grid.map((r) => Math.abs(r - row.raw)).sort((a, b) => a - b);
  return distances.length > 1 && distances[1] - distances[0] < 1e-9;
}

const FIELDS = ["n_items", "n_answered", "sum", "raw", "T", "T_lo", "T_hi", "pctl",
  "extrap", "approx", "flag_missing", "flag_none", "flag_extrap"];
const NORM_FIELDS = new Set(["T", "T_lo", "T_hi", "pctl", "extrap", "flag_extrap"]);

let checked = 0;
let errors = 0;
let borderline = 0;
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
  for (const k of ["frame", "gender", "age_group"]) {
    if (!equal(js.frame[k], rf[k] ?? null)) {
      errors++;
      messages.push(`Case ${c.id}: reference group ${k}: JS ${js.frame[k]} / R ${rf[k]}`);
    }
  }
  if ((rf.notes ?? 0) !== js.frame.notes.length) {
    errors++;
    messages.push(`Case ${c.id}: number of notes JS ${js.frame.notes.length} / R ${rf.notes}`);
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
      const normOnly = deviating.every((f) => NORM_FIELDS.has(f));
      if (normOnly && isBorderline(norms, jr, js.frame)) { borderline++; continue; }
      errors++;
      messages.push(`Case ${c.id} (${c.version}, ${mode}, ${js.frame.frame}): ${name}/${rr.scale}: ` +
        deviating.map((f) => `${f} JS ${jr[f]} / R ${rr[f]}`).join("; "));
    }
  }
}

console.log(`Reference: ${ref.created_with || file}`);
console.log(`${ref.cases.length} cases, ${checked} scale rows checked.`);
console.log(`Deviations: ${errors}. Borderline cases (raw score exactly between two norm rows): ${borderline}.`);
for (const m of messages.slice(0, 40)) console.log("  " + m);
if (messages.length > 40) console.log(`  ... and ${messages.length - 40} more`);
process.exit(errors ? 1 : 0);
