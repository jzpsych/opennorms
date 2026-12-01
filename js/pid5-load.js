// pid5-load.js – lädt Auswertungsschlüssel, Texte und Normtabellen im Browser.
// Es werden nur Dateien dieser Website abgerufen; Eingaben verlassen den Browser nicht.
// Die Adressen enthalten weder Alter noch Geschlecht der ausgewerteten Person.

import { zellnormenAus, altersnormenAus } from "./pid5-core.js";
import { t, aktuelleSprache } from "./i18n.js";

const BASIS = new URL("../data/pid5/", import.meta.url);
const ablage = new Map();

function einmal(schluessel, laden) {
  if (!ablage.has(schluessel)) {
    ablage.set(schluessel, laden().catch((e) => { ablage.delete(schluessel); throw e; }));
  }
  return ablage.get(schluessel);
}

async function hole(pfad, art) {
  const antwort = await fetch(new URL(pfad, BASIS));
  if (!antwort.ok) throw new Error(t("{pfad} konnte nicht geladen werden ({status}).", { pfad, status: antwort.status }));
  return art === "json" ? antwort.json() : antwort.text();
}

export const ladeDefinition = () => einmal("skalen", () => hole("scales.json", "json"));
// Ergebnistexte in der Sprache der Seite: texts_de.json oder texts_en.json
export const ladeTexte = () => einmal("texte", () => hole(`texts_${aktuelleSprache()}.json`, "json"));
export const ladeManifest = () => einmal("manifest", () => hole("norms/manifest.json", "json"));

export const ladeZellnormen = (version) =>
  einmal("zellen:" + version, async () => zellnormenAus(await hole(`norms/norms_${version}.csv`, "text")));

export const ladeAltersnormen = (version) =>
  einmal("alter:" + version, async () => altersnormenAus(await hole(`norms/age_${version}.json`, "json")));
