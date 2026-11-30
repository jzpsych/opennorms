// sprache.js – Sprache der Seite für die Rechner.
//
// Die Rechner sind auf Deutsch geschrieben. Auf englischen Seiten
// (<html lang="en">) schlägt t() jeden Text im Wörterbuch englisch.js nach,
// mit dem deutschen Text als Schlüssel; Platzhalter in geschweiften Klammern
// wie {n} ersetzt es durch die übergebenen Werte. Braucht derselbe deutsche
// Text an einer Stelle eine andere Übersetzung, steht vor ihm ein Stichwort mit
// senkrechtem Strich, etwa "Skala|stark erhöht"; angezeigt wird nur der Teil
// nach dem Strich, nachgeschlagen der ganze Text. Texte aus den Normdateien
// stehen dort in beiden Sprachen (Feld und Feld_en); feld() wählt die passende
// Fassung. tests/sprache.mjs prüft, dass jeder Text eine Übersetzung hat; fehlt
// trotzdem eine, bleibt der deutsche Text stehen und die Konsole meldet es.

import EN from "./englisch.js";

let sprache = "de";
const gemeldet = new Set();

// "de" oder "en"; ohne Seite (Node) gilt Deutsch
export function setzeSprache(code) {
  sprache = String(code ?? "").toLowerCase().startsWith("en") ? "en" : "de";
}
setzeSprache(globalThis.document?.documentElement?.lang);

export const aktuelleSprache = () => sprache;

// Gebietsschema für Zahlen und Datumsangaben
export const gebietsschema = () => (sprache === "en" ? "en-US" : "de-DE");

export function t(text, werte = null) {
  // ohne Übersetzung gilt der Text ohne das Stichwort vor dem Strich
  let s = text.slice(text.indexOf("|") + 1);
  if (sprache === "en") {
    if (Object.hasOwn(EN, text)) s = EN[text];
    else if (!gemeldet.has(text)) {
      gemeldet.add(text);
      console.warn(`Übersetzung fehlt: ${text}`);
    }
  }
  return werte ? s.replace(/\{(\w+)\}/g, (m, k) => (Object.hasOwn(werte, k) ? String(werte[k]) : m)) : s;
}

// Felder, die in beiden Sprachen meist gleich lauten (Kurzzitat, Literaturangabe,
// Name des Instruments); ein Feld mit _en ist dort nur nötig, wenn es abweicht.
export const SPRACHNEUTRAL = new Set(["kurz", "zitation", "instrument"]);

// Text aus einer Normdatei: auf Englisch `name_en`, sonst `name`
export function feld(objekt, name) {
  if (!objekt) return undefined;
  if (sprache !== "en") return objekt[name];
  if (objekt[name + "_en"] !== undefined) return objekt[name + "_en"];
  const wert = objekt[name];
  if (typeof wert === "string" && wert && !SPRACHNEUTRAL.has(name) && !gemeldet.has(wert)) {
    gemeldet.add(wert);
    console.warn(`Übersetzung fehlt: ${name}_en zu „${wert}“`);
  }
  return wert;
}
