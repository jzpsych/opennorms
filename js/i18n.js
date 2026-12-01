// i18n.js – language of the page for the calculators.
//
// The calculators are written in German, the primary language of the site. On
// English pages (<html lang="en">), t() looks up every text in the dictionary
// en.js, with the German text as the key, and replaces placeholders in braces
// such as {n} with the values passed. Where the same German text needs a
// different translation in one place, it is preceded by a keyword and a
// vertical bar, as in "Skala|stark erhöht"; only the part after the bar is
// shown, and the whole text is looked up. Texts from the norm files are given
// there in both languages (`name` and `name_en`); field() picks the matching
// version. tests/i18n.mjs checks that every text has a translation; if one is
// missing nevertheless, the German text is shown and the console reports it.

import EN from "./en.js";

let language = "de";
const reported = new Set();

// "de" or "en"; without a page (Node), German applies
export function setLanguage(code) {
  language = String(code ?? "").toLowerCase().startsWith("en") ? "en" : "de";
}
setLanguage(globalThis.document?.documentElement?.lang);

export const currentLanguage = () => language;

// Locale for numbers and dates
export const locale = () => (language === "en" ? "en-US" : "de-DE");

export function t(text, values = null) {
  // without a translation, the text applies without the keyword before the bar
  let s = text.slice(text.indexOf("|") + 1);
  if (language === "en") {
    if (Object.hasOwn(EN, text)) s = EN[text];
    else if (!reported.has(text)) {
      reported.add(text);
      console.warn(`Missing translation: ${text}`);
    }
  }
  return values ? s.replace(/\{(\w+)\}/g, (m, k) => (Object.hasOwn(values, k) ? String(values[k]) : m)) : s;
}

// Fields that mostly read the same in both languages (short reference, citation,
// name of the instrument); a field with _en is needed there only where it differs.
export const LANGUAGE_NEUTRAL = new Set(["short", "citation", "instrument"]);

// Text from a norm file: `name_en` in English, otherwise `name`
export function field(object, name) {
  if (!object) return undefined;
  if (language !== "en") return object[name];
  if (object[name + "_en"] !== undefined) return object[name + "_en"];
  const value = object[name];
  if (typeof value === "string" && value && !LANGUAGE_NEUTRAL.has(name) && !reported.has(value)) {
    reported.add(value);
    console.warn(`Missing translation: ${name}_en for "${value}"`);
  }
  return value;
}
