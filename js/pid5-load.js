// pid5-load.js – loads the scoring key, texts, and norm tables in the browser.
// Only files of this site are requested; entries do not leave the browser.
// The addresses contain neither the age nor the gender of the assessed person.

import { cellNormsFrom, ageNormsFrom } from "./pid5-core.js";
import { t, currentLanguage } from "./i18n.js";

const DATA = new URL("../data/pid5/", import.meta.url);
const cache = new Map();

function once(key, load) {
  if (!cache.has(key)) {
    cache.set(key, load().catch((e) => { cache.delete(key); throw e; }));
  }
  return cache.get(key);
}

async function fetchFile(path, type) {
  const response = await fetch(new URL(path, DATA));
  if (!response.ok) throw new Error(t("{path} konnte nicht geladen werden ({status}).", { path, status: response.status }));
  return type === "json" ? response.json() : response.text();
}

export const loadDefinition = () => once("scales", () => fetchFile("scales.json", "json"));
// Result texts in the language of the page: texts_de.json or texts_en.json
export const loadTexts = () => once("texts", () => fetchFile(`texts_${currentLanguage()}.json`, "json"));
export const loadManifest = () => once("manifest", () => fetchFile("norms/manifest.json", "json"));

export const loadCellNorms = (version) =>
  once("cells:" + version, async () => cellNormsFrom(await fetchFile(`norms/norms_${version}.csv`, "text")));

export const loadAgeNorms = (version) =>
  once("age:" + version, async () => ageNormsFrom(await fetchFile(`norms/age_${version}.json`, "json")));
