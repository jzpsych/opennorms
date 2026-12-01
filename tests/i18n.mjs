// i18n.mjs – checks of the English version:  node tests/i18n.mjs
//
// 1. Every t("…") in js/*.js has an entry in js/en.js with the same
//    placeholders; no entry is orphaned.
// 2. Every norm file also gives every displayed text in English (field_en).
// 3. data/pid5/texts_de.json and texts_en.json have the same keys and
//    placeholders; scales.json names all scales in both languages.
// 4. The messages of the norm core appear in English, without a warning.

import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import EN from "../js/en.js";
import { setLanguage, t, field, LANGUAGE_NEUTRAL } from "../js/i18n.js";
import { scoreItems } from "../js/norms-core.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (...parts) => readFileSync(join(root, ...parts), "utf8");
const json = (...parts) => JSON.parse(read(...parts));

let n = 0;
function check(name, f) {
  f();
  n++;
  console.log("ok  " + name);
}

const placeholders = (s) => [...new Set([...String(s).matchAll(/\{(\w+)\}/g)].map((m) => m[1]))].sort();

// --- 1. Dictionary ----------------------------------------------------------

// Lines that start with // are comments
const withoutComments = (text) => text.split("\n").filter((line) => !line.trim().startsWith("//")).join("\n");
const sources = readdirSync(join(root, "js")).filter((f) => f.endsWith(".js") && !["en.js", "i18n.js"].includes(f));
const used = new Map();
for (const file of sources) {
  const text = withoutComments(read("js", file));
  for (const m of text.matchAll(/(?<![\w.$])t\(\s*("(?:[^"\\]|\\.)*"|`(?:[^`\\$]|\\.)*`)/g)) {
    const literal = m[1];
    const s = literal.startsWith('"') ? JSON.parse(literal) : literal.slice(1, -1);
    if (!used.has(s)) used.set(s, new Set());
    used.get(s).add(file);
  }
  check(`${file}: t() only with fixed texts`, () => {
    const dynamic = [...text.matchAll(/(?<![\w.$])t\(\s*(?!["`])([^)]{0,40})/g)].map((m) => m[1]);
    assert.deepEqual(dynamic, [], "t() with a variable: the text cannot be checked");
    const templates = [...text.matchAll(/(?<![\w.$])t\(\s*`[^`]*\$\{/g)];
    assert.equal(templates.length, 0, "t() with ${…}: pass values as placeholders");
  });
}

check(`Dictionary: all ${used.size} texts translated`, () => {
  const missing = [...used.keys()].filter((s) => !Object.hasOwn(EN, s));
  assert.deepEqual(missing, []);
});

check("Dictionary: no orphaned entries", () => {
  const orphaned = Object.keys(EN).filter((s) => !used.has(s));
  assert.deepEqual(orphaned, []);
});

check("Dictionary: placeholders match", () => {
  const wrong = Object.entries(EN).filter(([de, en]) => placeholders(de).join() !== placeholders(en).join());
  assert.deepEqual(wrong, []);
});

check("Dictionary: no empty or unchanged sentences", () => {
  const empty = Object.entries(EN).filter(([, en]) => typeof en !== "string" || !en.trim());
  assert.deepEqual(empty, []);
  // an unchanged sentence is usually forgotten (words such as "Items" may stay the same)
  const same = Object.entries(EN).filter(([de, en]) => de === en && de.split(" ").length > 2);
  assert.deepEqual(same, []);
});

// --- 2. Norm files ----------------------------------------------------------

// displayed texts; the "name" of the file itself is not displayed
const DISPLAYED = ["label", "explanation", "note", "name", "title", "reason", "method", "sample", "location", "created_with"];

function missingFields(object, path, list) {
  if (Array.isArray(object)) {
    object.forEach((o, i) => missingFields(o, `${path}[${i}]`, list));
  } else if (object && typeof object === "object") {
    for (const [k, v] of Object.entries(object)) {
      if (path && DISPLAYED.includes(k) && typeof v === "string" && v.trim()) {
        const en = object[k + "_en"];
        if (typeof en !== "string" || !en.trim()) list.push(`${path}.${k}`);
      }
      if (k.endsWith("_en") && !Object.hasOwn(object, k.slice(0, -3))) list.push(`${path}.${k} without German field`);
      if (typeof v === "object") missingFields(v, `${path}.${k}`, list);
    }
  }
  return list;
}

for (const file of readdirSync(join(root, "data", "norms")).filter((f) => f.endsWith(".json"))) {
  check(`${file}: English fields complete`, () => {
    const def = json("data", "norms", file);
    assert.deepEqual(missingFields(def, "", []), []);
    for (const k of LANGUAGE_NEUTRAL) assert.ok(!DISPLAYED.includes(k));
  });
}

// --- 3. PID-5 ---------------------------------------------------------------

function leaves(o, path = "", list = new Map()) {
  if (Array.isArray(o) || (o && typeof o === "object")) {
    for (const [k, v] of Object.entries(o)) leaves(v, `${path}.${k}`, list);
  } else {
    list.set(path, o);
  }
  return list;
}

check("PID-5 texts: same keys and placeholders in both languages", () => {
  const de = leaves(json("data", "pid5", "texts_de.json"));
  const en = leaves(json("data", "pid5", "texts_en.json"));
  assert.deepEqual([...en.keys()].sort(), [...de.keys()].sort());
  const wrong = [...de].filter(([k, v]) => placeholders(v).join() !== placeholders(en.get(k)).join()).map(([k]) => k);
  assert.deepEqual(wrong, []);
  const empty = [...en].filter(([, v]) => typeof v === "string" && !v.trim()).map(([k]) => k);
  assert.deepEqual(empty, []);
});

check("PID-5 scales: labels in German and English", () => {
  const { labels } = json("data", "pid5", "scales.json");
  const de = leaves(labels.de);
  const en = leaves(labels.en);
  assert.deepEqual([...en.keys()].sort(), [...de.keys()].sort());
});

// --- 4. Messages in English -------------------------------------------------

check("Norm core: English messages without a warning", () => {
  const warnings = [];
  const warn = console.warn;
  console.warn = (m) => warnings.push(m);
  try {
    setLanguage("en");
    assert.equal(t("Der Summenwert liegt zwischen {min} und {max}.", { min: 12, max: 48 }), "The sum score must be between 12 and 48.");
    assert.equal(t("{from} bis {to}", { from: 1, to: 4 }), "1 to 4");
    // keyword before the bar: a translation of its own, not displayed
    assert.equal(t("Skala|stark erhöht"), "severe");
    assert.equal(t("stark erhöht"), "severely elevated");
    assert.equal(field({ title: "Publizierte Normen", title_en: "Published norms" }, "title"), "Published norms");
    assert.equal(field({ short: "Spitzer et al. (2021)" }, "short"), "Spitzer et al. (2021)");
    const def = json("data", "norms", "lpfs-bf.json");
    const responses = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [i + 1, "2"]));
    assert.equal(scoreItems(def, { ...responses, 1: "5" }).error, "Invalid entry for item 1 (allowed: 1 to 4).");
    assert.deepEqual(scoreItems(def, responses).subscales.map((s) => s.name), ["Self", "Interpersonal"]);
    assert.deepEqual(warnings, []);
    // a missing text stays German and is reported
    assert.equal(t("Diesen Text gibt es nicht."), "Diesen Text gibt es nicht.");
    assert.equal(warnings.length, 1);
    setLanguage("de");
    assert.equal(t("Der Summenwert liegt zwischen {min} und {max}.", { min: 12, max: 48 }), "Der Summenwert liegt zwischen 12 und 48.");
    assert.equal(t("Skala|stark erhöht"), "stark erhöht");
  } finally {
    console.warn = warn;
    setLanguage("de");
  }
});

console.log(`\n${n} checks passed.`);
