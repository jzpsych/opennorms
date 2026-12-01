// Klicktest der fertigen Website.
//
// Öffnet jede Seite der Sitemap (deutsche Seiten und englische unter en/) und
// die Fehlerseite bei 1280 und 390 Pixeln Breite und prüft dabei:
//   - keine Skriptfehler, Konsolenmeldungen oder fehlgeschlagenen Abrufe,
//   - keine Anfragen an andere Server, keine Cookies, kein Browserspeicher,
//   - Barrierefreiheit nach WCAG 2.2, Stufen A und AA (axe-core), mit
//     aufgeklappten Erläuterungen,
//   - keine waagrechte Scrollleiste, auch nicht auf dem Telefon und auch
//     nicht mit einer breiten Systemschrift,
//   - genau eine Hauptüberschrift je Seite,
//   - erreichbare interne Links und vorhandene Sprungziele,
//   - Rechnerübersicht und Instrumentenliste verlinken alle Seiten, die
//     Filter der Instrumentenliste zeigen die passenden Zeilen,
//   - jede Seite gibt es in beiden Sprachen, sie nennt ihre Sprache, und der
//     Sprachumschalter führt zur selben Seite in der anderen Sprache,
//   - auf englischen Seiten keine deutschen Wörter der Oberfläche, außer in
//     Literaturangaben und in Abschnitten, die als Deutsch ausgezeichnet sind.
// In jedem Rechner trägt der Test die Beispielwerte ein und wertet sie aus.
// Danach rechnet er jede Kombination aus Normgrundlage, Bezugsgruppe,
// Geschlecht und Intervallart durch. Itemeingabe, Schnelleingabe und
// Gesamtwerteingabe müssen dasselbe Ergebnis liefern.
//
// Aufruf, nachdem `python3 tools/render.py` den Ordner _site erzeugt hat:
//   (cd _site && python3 -m http.server 8000 --bind 127.0.0.1) &
//   node tests/site.mjs http://127.0.0.1:8000/
// Benötigt die npm-Pakete playwright (mit Chromium) und axe-core.

import { createRequire } from "node:module";
import { readFileSync } from "node:fs";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const AXE = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");

const BASIS = new URL(process.argv[2] ?? "http://127.0.0.1:8000/");
const AXE_REGELN = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const BREITEN = [1280, 390];

const fehler = []; // { ort, text }
const melde = (ort, text) => fehler.push({ ort, text });
const zaehler = { auswertungen: 0, links: 0, sprungziele: 0, weiterleitungen: 0 };

const links = new Map(); // Adresse ohne Sprungziel -> Seite, auf der der Link steht
const sprungziele = new Map(); // "pfad#ziel" -> Seite, auf der der Link steht
const ids = new Map(); // pfad -> vorhandene ids
let SITE = null; // Ursprung der veröffentlichten Website laut Sitemap

// --------------------------------------------------------------------------
// Adressen
// --------------------------------------------------------------------------

const eigen = (u) => u.origin === BASIS.origin;

// Englische Seiten liegen unter en/, alle anderen sind deutsch
const sprache = (pfad) => (pfad.startsWith("en/") ? "en" : "de");
const ohneSprache = (pfad) => pfad.replace(/^en\//, "");
// dieselbe Seite in der anderen Sprache; die Fehlerseite führt zur englischen Startseite
const gegenstueck = (pfad) => (pfad === "404.html" ? "en/index.html" : sprache(pfad) === "en" ? ohneSprache(pfad) : "en/" + pfad);

// Adressen der veröffentlichten Website auf den Testserver umlenken
function lokal(adresse) {
  const u = new URL(adresse, BASIS);
  if (SITE && u.origin === SITE) return new URL(u.pathname.replace(/^\//, "") + u.search + u.hash, BASIS);
  return u;
}

function pfadVon(u) {
  let p = u.pathname.slice(BASIS.pathname.length);
  if (p === "" || p.endsWith("/")) p += "index.html";
  return decodeURIComponent(p);
}

async function seitenliste() {
  const antwort = await fetch(new URL("sitemap.xml", BASIS));
  if (!antwort.ok) throw new Error(`sitemap.xml ist nicht abrufbar (Status ${antwort.status})`);
  const orte = [...(await antwort.text()).matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => new URL(m[1]));
  if (!orte.length) throw new Error("sitemap.xml nennt keine Seiten");
  SITE = orte[0].origin;
  return [...new Set(orte.map((u) => u.pathname.replace(/^\//, "")))].sort();
}

// --------------------------------------------------------------------------
// Allgemeine Prüfungen
// --------------------------------------------------------------------------

async function oeffne(kontext, pfad, breite) {
  const seite = await kontext.newPage();
  const ort = `${pfad} bei ${breite} px`;
  seite.on("console", (m) => {
    if (m.type() === "error" || m.type() === "warning") melde(ort, `Konsole (${m.type()}): ${m.text()}`);
  });
  seite.on("pageerror", (e) => melde(ort, `Skriptfehler: ${e.message}`));
  seite.on("requestfailed", (r) => {
    if (eigen(new URL(r.url()))) melde(ort, `Abruf fehlgeschlagen: ${r.url()} (${r.failure()?.errorText ?? "ohne Angabe"})`);
  });
  seite.on("response", (r) => {
    if (r.status() >= 400) melde(ort, `Abruf mit Status ${r.status()}: ${r.url()}`);
  });
  await seite.route("**/*", (route) => {
    const u = new URL(route.request().url());
    if (eigen(u)) return route.continue();
    melde(ort, `Anfrage an einen anderen Server: ${u.href}`);
    return route.abort("blockedbyclient");
  });
  const antwort = await seite.goto(new URL(pfad, BASIS).href, { waitUntil: "networkidle" });
  if (antwort?.status() !== 200) melde(ort, `Seite antwortet mit Status ${antwort?.status() ?? "(keine Antwort)"}`);
  return { seite, ort };
}

// Systemschriften sind verschieden breit, auf Linux-Rechnern ist es oft DejaVu
// Sans. Die Breitenprüfung läuft deshalb zweimal: mit der Schrift, die der
// Browser für die Seite wählt, und mit einer breiten Ersatzschrift.
const BREITE_SCHRIFT = 'body, body * { font-family: "DejaVu Sans", Verdana, sans-serif !important; }';

function ermittleUeberstand() {
  const cw = document.documentElement.clientWidth;
  const sw = document.documentElement.scrollWidth;
  if (sw <= cw + 1) return null;
  const beschreibe = (e) => e.tagName.toLowerCase() + (e.id ? "#" + e.id : "") + [...e.classList].map((k) => "." + k).join("");
  // Inhalt eines Bereichs mit eigener Scrollleiste verbreitert die Seite nicht
  const eingefasst = (knoten) => {
    for (let a = knoten.parentElement; a && a !== document.body; a = a.parentElement) {
      if (getComputedStyle(a).overflowX !== "visible") return true;
    }
    return false;
  };
  const kandidaten = [...document.querySelectorAll("body *")].filter((e) => e.getBoundingClientRect().right > cw + 1 && !eingefasst(e));
  const funde = kandidaten.filter((e) => ![...e.children].some((k) => kandidaten.includes(k))).map(beschreibe);
  // Ein langes Wort kann aus seinem Block ragen, ohne dass ein Element breiter wird
  const gang = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let t = gang.nextNode(); t && funde.length < 4; t = gang.nextNode()) {
    if (!t.textContent.trim() || eingefasst(t)) continue;
    const bereich = document.createRange();
    bereich.selectNodeContents(t);
    if ([...bereich.getClientRects()].some((r) => r.right > cw + 1)) {
      funde.push(`${beschreibe(t.parentElement)} „${t.textContent.trim().slice(0, 60)}“`);
    }
  }
  return { sw, cw, funde: funde.slice(0, 4) };
}

async function pruefeBreite(seite, ort, wann = "") {
  for (const schrift of ["", " bei breiter Schrift"]) {
    const stil = schrift ? await seite.addStyleTag({ content: BREITE_SCHRIFT }) : null;
    const zuBreit = await seite.evaluate(ermittleUeberstand);
    if (stil) await stil.evaluate((s) => s.remove());
    if (zuBreit) {
      melde(ort, `Seite${wann} ist${schrift} ${zuBreit.sw} px breit statt ${zuBreit.cw} px (ragt hinaus: ${zuBreit.funde.join(", ") || "nicht ermittelt"})`);
      return;
    }
  }
}

async function pruefeSpeicher(seite, ort) {
  const s = await seite.evaluate(() => ({
    cookie: document.cookie,
    schluessel: [
      ...Object.keys(localStorage).map((k) => "localStorage " + k),
      ...Object.keys(sessionStorage).map((k) => "sessionStorage " + k),
    ],
  }));
  if (s.cookie) melde(ort, `Cookie gesetzt: ${s.cookie}`);
  if (s.schluessel.length) melde(ort, `Browserspeicher benutzt: ${s.schluessel.join(", ")}`);
}

async function pruefeSprache(seite, ort, pfad) {
  const { lang, umschalter } = await seite.evaluate(() => ({
    lang: document.documentElement.lang,
    umschalter: [...document.querySelectorAll("a.sprachwahl")].map((a) => a.href),
  }));
  if (!lang.startsWith(sprache(pfad))) melde(ort, `Sprache der Seite „${lang}“ statt „${sprache(pfad)}“`);
  if (umschalter.length !== 1) {
    melde(ort, `${umschalter.length} Sprachumschalter statt einem`);
    return;
  }
  const ziel = pfadVon(lokal(umschalter[0]));
  if (ziel !== gegenstueck(pfad)) melde(ort, `Der Sprachumschalter führt zu ${ziel} statt zu ${gegenstueck(pfad)}`);
}

// Wörter, die nur in einer unübersetzten Oberfläche vorkommen
const DEUTSCH = "\\b(Prozentrang|Prozentränge|Normgrundlage|Bezugsgruppe|Auswerten|Auswertung|Ergebnis|Normwert|Normwerte|Intervall|Gesamtwert|Summenwert|Mittelwert|Frauen|Männer|Jahre|Bitte|Seite|Eingabe)\\b";

async function pruefeDeutsch(seite, ort) {
  const funde = await seite.evaluate((quelle) => {
    const muster = new RegExp(quelle, "g");
    const ausgenommen = 'script, style, noscript, [lang^="de"], #references, #literatur, .literatur, .literaturangabe';
    const gefunden = new Set();
    const gang = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let t = gang.nextNode(); t; t = gang.nextNode()) {
      if (t.parentElement?.closest(ausgenommen)) continue;
      for (const m of t.textContent.matchAll(muster)) gefunden.add(m[0]);
    }
    return [...gefunden];
  }, DEUTSCH);
  if (funde.length) melde(ort, `Deutsche Wörter auf der englischen Seite: ${funde.join(", ")}`);
}

async function pruefeAxe(seite, ort, wann = "") {
  // Ruhezustand: kein Fokus, Maus abseits, Übergänge abgeschlossen. Erläuterungen
  // aufklappen, damit auch ihr Inhalt geprüft wird.
  await seite.mouse.move(0, 0);
  await seite.evaluate(() => {
    document.activeElement?.blur?.();
    document.querySelectorAll("details:not([open])").forEach((d) => {
      d.open = true;
      d.dataset.klicktest = "1";
    });
  });
  await seite.waitForTimeout(400);
  if (!(await seite.evaluate(() => typeof window.axe === "object"))) await seite.addScriptTag({ content: AXE });
  const ergebnis = await seite.evaluate((regeln) => window.axe.run(document, {
    runOnly: { type: "tag", values: regeln }, resultTypes: ["violations"],
  }), AXE_REGELN);
  for (const v of ergebnis.violations) {
    const ziele = v.nodes.map((n) => n.target.join(" "));
    const weitere = ziele.length > 3 ? ` und ${ziele.length - 3} weitere` : "";
    const genauer = v.nodes[0]?.any?.[0]?.message ?? v.nodes[0]?.all?.[0]?.message ?? "";
    melde(ort, `Barrierefreiheit${wann}: ${v.id} (${v.impact}): ${v.help}. Betroffen: ${ziele.slice(0, 3).join(" | ")}${weitere}${genauer ? `. ${genauer}` : ""}`);
  }
  await seite.evaluate(() => document.querySelectorAll("details[data-klicktest]").forEach((d) => {
    d.open = false;
    delete d.dataset.klicktest;
  }));
}

async function sammleLinks(seite, pfad) {
  const { verweise, vorhanden } = await seite.evaluate(() => ({
    verweise: [
      ...[...document.querySelectorAll("a[href]")].map((a) => a.href),
      ...[...document.querySelectorAll("link[href]")].filter((l) => l.rel !== "preconnect" && l.rel !== "dns-prefetch").map((l) => l.href),
      ...[...document.querySelectorAll('meta[property="og:image"], meta[name="twitter:image"]')].map((m) => m.content),
      ...[...document.querySelectorAll("img[src], script[src], iframe[src]")].map((e) => e.src),
    ],
    vorhanden: [...document.querySelectorAll("[id], a[name]")].map((e) => e.id || e.getAttribute("name")),
  }));
  ids.set(pfad, new Set(vorhanden));
  const ziele = new Set();
  for (const v of verweise) {
    let u;
    try { u = lokal(v); } catch { continue; }
    if (!eigen(u)) continue;
    const ohne = new URL(u);
    ohne.hash = "";
    ziele.add(pfadVon(ohne));
    if (!links.has(ohne.href)) links.set(ohne.href, pfad);
    if (u.hash.length > 1) {
      const z = `${pfadVon(u)}#${decodeURIComponent(u.hash.slice(1))}`;
      if (!sprungziele.has(z)) sprungziele.set(z, pfad);
    }
  }
  return ziele;
}

const werteVon = (seite, name) => seite.$$eval(`input[name="${name}"]:not([disabled])`, (el) => el.map((e) => e.value));

async function auswerten(seite, ort, ziel, was) {
  await seite.click(".pr-form .pr-knopf");
  try {
    await seite.waitForSelector(`${ziel}:not([hidden])`, { timeout: 5000 });
  } catch {
    const meldungen = await seite.$$eval(".pr-form .pr-fehler, .pr-form .pr-status", (el) => el.map((e) => e.textContent.trim()).filter(Boolean));
    melde(ort, `${was}: kein Ergebnis${meldungen.length ? ` (${meldungen.join("; ")})` : ""}`);
    return false;
  }
  zaehler.auswertungen++;
  return true;
}

// --------------------------------------------------------------------------
// Rechner
// --------------------------------------------------------------------------

async function bereit(seite, pfad) {
  if (ohneSprache(pfad) === "calculators/pid5.html") await seite.waitForSelector("#pid5-rechner form");
  else await seite.waitForSelector('.normrechner[data-bereit="1"]');
}

async function beispielAuswerten(seite, ort, ziel) {
  await seite.click('[data-aktion="beispiel"]');
  await seite.waitForSelector(`${ziel}:not([hidden])`);
  zaehler.auswertungen++;
  if (!(await seite.locator(`${ziel} .pr-beispiel-marke`).count())) melde(ort, "Beispielauswertung ohne Hinweis auf die erfundene Person");
}

async function pruefeNormrechner(seite, ort) {
  const kennwert = () => seite.innerText("#nr-ergebnis .nr-kennwert");
  await beispielAuswerten(seite, ort, "#nr-ergebnis");
  const beispiel = await kennwert();
  if (!/\d/.test(beispiel)) melde(ort, `Beispielauswertung ohne Normwert: ${beispiel.slice(0, 80)}`);

  if (await seite.locator("[data-nr]").count()) {
    const roh = (await seite.locator("#nr-ergebnis tr.pr-gesamt td.num").first().innerText()).trim();
    const antworten = await seite.$$eval("[data-nr]", (el) => el.map((e) => e.value || ".").join(""));

    // Neue Auswertung leert die Eingabe, die Schnelleingabe füllt sie wieder
    await seite.click('[data-aktion="neu"]');
    if (!(await seite.locator("#nr-ergebnis").isHidden())) melde(ort, "„Neue Auswertung“ blendet das Ergebnis nicht aus");
    const stehen = await seite.$$eval("[data-nr]", (el) => el.filter((e) => e.value !== "").length);
    if (stehen) melde(ort, `„Neue Auswertung“ lässt ${stehen} Itemantworten stehen`);
    await seite.click("details.pr-schnell > summary");
    await seite.fill(".pr-schnellfeld", antworten);
    await seite.click('[data-aktion="schnell"]');
    const uebernommen = await seite.$$eval("[data-nr]", (el) => el.map((e) => e.value || ".").join(""));
    if (uebernommen !== antworten) melde(ort, "Die Schnelleingabe überträgt die Antworten nicht unverändert");
    if (await auswerten(seite, ort, "#nr-ergebnis", "Schnelleingabe") && (await kennwert()) !== beispiel) {
      melde(ort, "Die Schnelleingabe liefert ein anderes Ergebnis als die Itemeingabe");
    }

    // Gesamtwert eingeben: bei Mittelwertskalen die Summe der Itemantworten
    const summe = roh.match(/(?:Summe|Sum)\s+(\d+)/);
    await seite.check('input[name="modus"][value="gesamt"]');
    if (summe) await seite.check('input[name="wertModus"][value="summe"]');
    await seite.fill('input[name="wert"]', summe ? summe[1] : roh);
    if (await auswerten(seite, ort, "#nr-ergebnis", `Gesamtwert ${summe ? summe[1] : roh}`) && (await kennwert()) !== beispiel) {
      melde(ort, "Die Gesamtwerteingabe liefert ein anderes Ergebnis als die Itemeingabe");
    }
  }

  // Jede Kombination aus Normgrundlage, Bezugsgruppe und Geschlecht; zu jedem
  // Normwert gehört ein Prozentrang (bei T-Werten umgerechnet oder aus der Tabelle)
  for (const quelle of await werteVon(seite, "quelle")) {
    await seite.check(`input[name="quelle"][value="${quelle}"]`);
    for (const art of await werteVon(seite, "art")) {
      await seite.check(`input[name="art"][value="${art}"]`);
      if (art.includes("alter")) await seite.fill('input[name="alter"]', "34");
      const geschlechter = art.includes("geschlecht") ? await werteVon(seite, "geschlecht") : [null];
      for (const g of geschlechter) {
        if (g) await seite.check(`input[name="geschlecht"][value="${g}"]`);
        const was = [quelle, art, g].filter(Boolean).join(", ");
        if (!(await auswerten(seite, ort, "#nr-ergebnis", was))) continue;
        const text = await kennwert();
        if (!/\d/.test(text)) melde(ort, `${was}: Ergebnis ohne Normwert`);
        else if (!/Prozentrang|percentile rank/i.test(text)) melde(ort, `${was}: Ergebnis ohne Prozentrang`);
      }
    }
  }
}

async function pruefePid5(seite, ort) {
  await beispielAuswerten(seite, ort, "#pr-ergebnis");
  const zeilen = await seite.locator("#pr-ergebnis table tbody tr").count();
  if (zeilen < 25) melde(ort, `Die Beispielauswertung zeigt nur ${zeilen} Tabellenzeilen`);
  const kopf = await seite.locator("#pr-ergebnis table thead").first().innerText();
  if (!/Prozentrang|percentile rank/i.test(kopf) || !/Intervall|interval/i.test(kopf)) melde(ort, `Die Ergebnistabelle nennt nicht Prozentrang und Intervall: ${kopf.replace(/\s+/g, " ")}`);
  for (const rahmen of await werteVon(seite, "rahmen")) {
    await seite.check(`input[name="rahmen"][value="${rahmen}"]`);
    await auswerten(seite, ort, "#pr-ergebnis", `Bezugsgruppe ${rahmen}`);
  }
}

// --------------------------------------------------------------------------
// Übersichten
// --------------------------------------------------------------------------

async function pruefeFilter(seite, ort) {
  await seite.waitForSelector("#il-filter:not([hidden])");
  const sichtbar = (merkmal) => seite.$$eval(".il-tabelle tbody tr:not([hidden])", (z, m) => z.map((e) => e.dataset[m]), merkmal);
  const alle = await seite.locator(".il-tabelle tbody tr").count();
  for (const b of await seite.$$eval("#il-bereich option", (o) => o.map((e) => e.value).filter(Boolean))) {
    await seite.selectOption("#il-bereich", b);
    const z = await sichtbar("bereich");
    if (!z.length || z.some((x) => x !== b)) melde(ort, `Der Filter „${b}“ zeigt die falschen Zeilen`);
    const anzahl = await seite.innerText("#il-anzahl");
    if (!anzahl.startsWith(`${z.length} `)) melde(ort, `Der Filter „${b}“ zeigt ${z.length} Zeilen, die Anzahl lautet „${anzahl}“`);
  }
  await seite.selectOption("#il-bereich", "");
  await seite.check("#il-mit-rechner");
  const mit = await sichtbar("rechner");
  if (!mit.length || mit.some((x) => x !== "ja")) melde(ort, "Der Filter „nur mit Normrechner“ zeigt Zeilen ohne Rechner");
  const beschriftung = await seite.innerText('label[for="il-mit-rechner"]');
  if (!beschriftung.includes(`(${mit.length})`)) melde(ort, `„${beschriftung.trim()}“ passt nicht zu ${mit.length} Zeilen mit Rechner`);
  await seite.uncheck("#il-mit-rechner");
  if ((await seite.locator(".il-tabelle tbody tr:not([hidden])").count()) !== alle) melde(ort, "Ohne Filter fehlen Zeilen");
}

// --------------------------------------------------------------------------
// Links
// --------------------------------------------------------------------------

// Old addresses that redirect to the current pages (tools/redirects.json)
const REDIRECTS = JSON.parse(readFileSync(new URL("../tools/redirects.json", import.meta.url), "utf8"));

async function pruefeLinks() {
  for (const [adresse, quelle] of links) {
    if (Object.hasOwn(REDIRECTS.pages, ohneSprache(pfadVon(new URL(adresse))))) melde(quelle, `Link to an old address that only redirects: ${pfadVon(new URL(adresse))}`);
    let antwort = await fetch(adresse, { method: "HEAD" });
    if (antwort.status === 405 || antwort.status === 501) antwort = await fetch(adresse);
    if (antwort.status !== 200) melde(quelle, `Link ins Leere (Status ${antwort.status}): ${pfadVon(new URL(adresse))}`);
    zaehler.links++;
  }
  for (const [ziel, quelle] of sprungziele) {
    const raute = ziel.indexOf("#");
    const vorhanden = ids.get(ziel.slice(0, raute));
    if (!vorhanden) continue; // keine Seite der Sitemap, etwa ein PDF
    if (!vorhanden.has(ziel.slice(raute + 1))) melde(quelle, `Sprungziel fehlt: ${ziel}`);
    zaehler.sprungziele++;
  }
}

// Every old page address leads to the current page, with query and fragment.
// Files from renamed folders are forwarded by 404.html, which GitHub Pages
// serves for unknown addresses; the test server does not, so the test serves
// it for the old address itself.
async function pruefeWeiterleitungen(browser) {
  const kontext = await browser.newContext();
  kontext.setDefaultTimeout(10000);
  const seite = await kontext.newPage();
  seite.on("pageerror", (e) => melde("redirects", `Skriptfehler: ${e.message}`));
  const prefixes = ["", "en/"];
  for (const prefix of prefixes) {
    for (const [alt, neu] of Object.entries(REDIRECTS.pages)) {
      const ziel = new URL(prefix + neu + "?probe=1#probe", BASIS).href;
      try {
        await seite.goto(new URL(prefix + alt + "?probe=1#probe", BASIS).href, { waitUntil: "commit" });
        await seite.waitForURL(ziel);
        zaehler.weiterleitungen++;
      } catch {
        melde(prefix + alt, `Does not redirect to ${prefix + neu} (ends at ${pfadVon(new URL(seite.url()))})`);
      }
    }
  }
  const fehlerseite = await (await fetch(new URL("404.html", BASIS))).text();
  for (const [altOrdner, neuOrdner] of Object.entries(REDIRECTS.folders)) {
    for (const prefix of prefixes) {
      // a file that the pages link to, under its old address
      const datei = [...links.keys()].map((a) => pfadVon(new URL(a))).find((p) => p.startsWith(prefix + neuOrdner));
      if (!datei) {
        melde("redirects", `No link into ${prefix + neuOrdner} to test the folder redirect with`);
        continue;
      }
      const alt = prefix + altOrdner + datei.slice((prefix + neuOrdner).length);
      let angekommen = null;
      await seite.route((u) => pfadVon(u) === alt, (r) => r.fulfill({ status: 404, contentType: "text/html; charset=utf-8", body: fehlerseite }));
      await seite.route((u) => pfadVon(u) === datei, (r) => { angekommen = pfadVon(new URL(r.request().url())); return r.fulfill({ status: 200, contentType: "text/plain", body: "ok" }); });
      try {
        await seite.goto(new URL(alt, BASIS).href, { waitUntil: "commit" });
        await seite.waitForURL((u) => pfadVon(u) === datei);
      } catch { /* reported below */ }
      if (angekommen === datei) zaehler.weiterleitungen++;
      else melde(alt, `404.html does not forward to ${datei}`);
      await seite.unrouteAll();
    }
  }
  await kontext.close();
}

// --------------------------------------------------------------------------
// Ablauf
// --------------------------------------------------------------------------

const seiten = [...(await seitenliste()), "404.html"];
const rechner = seiten.filter((p) => /^(en\/)?calculators\/.+\.html$/.test(p) && ohneSprache(p) !== "calculators/index.html");
const instrumente = seiten.filter((p) => /^(en\/)?instruments\/.+\.html$/.test(p));
if (!rechner.length) melde("sitemap.xml", "keine Rechnerseiten");
if (!seiten.some((p) => sprache(p) === "en")) melde("sitemap.xml", "keine englischen Seiten");
for (const p of seiten) {
  if (!seiten.includes(gegenstueck(p))) melde("sitemap.xml", `${p} fehlt in der anderen Sprache (${gegenstueck(p)})`);
}

const browser = await chromium.launch();
try {
  for (const breite of BREITEN) {
    const kontext = await browser.newContext({ viewport: { width: breite, height: breite > 600 ? 900 : 844 }, locale: "de-DE" });
    kontext.setDefaultTimeout(10000);
    for (const pfad of seiten) {
      const { seite, ort } = await oeffne(kontext, pfad, breite);
      try {
        const istRechner = rechner.includes(pfad);
        if (istRechner) await bereit(seite, pfad);
        const h1 = await seite.locator("h1").count();
        if (h1 !== 1) melde(ort, `${h1} Hauptüberschriften (h1) statt einer`);
        if (breite === BREITEN[0]) {
          const ziele = await sammleLinks(seite, pfad);
          // Übersichten verlinken alle Seiten ihrer Sprache
          const fehlt = (liste) => liste.filter((p) => sprache(p) === sprache(pfad) && !ziele.has(p)).join(", ");
          if (ohneSprache(pfad) === "calculators/index.html" && fehlt(rechner)) melde(ort, `Die Übersicht verlinkt nicht: ${fehlt(rechner)}`);
          if (ohneSprache(pfad) === "instruments.html" && fehlt(instrumente)) melde(ort, `Die Liste verlinkt nicht: ${fehlt(instrumente)}`);
          await pruefeSprache(seite, ort, pfad);
        }
        await pruefeBreite(seite, ort);
        await pruefeAxe(seite, ort);
        if (ohneSprache(pfad) === "instruments.html") await pruefeFilter(seite, ort);
        const istPid5 = ohneSprache(pfad) === "calculators/pid5.html";
        if (istRechner) {
          const ziel = istPid5 ? "#pr-ergebnis" : "#nr-ergebnis";
          if (breite === BREITEN[0]) {
            if (istPid5) await pruefePid5(seite, ort);
            else await pruefeNormrechner(seite, ort);
          } else {
            await beispielAuswerten(seite, ort, ziel);
          }
          await pruefeBreite(seite, ort, " mit Ergebnis");
          await pruefeAxe(seite, ort, " mit Ergebnis");
        }
        // nach den Auswertungen, damit auch die Ergebnisse geprüft sind
        if (sprache(pfad) === "en" && breite === BREITEN[0]) await pruefeDeutsch(seite, ort);
        await pruefeSpeicher(seite, ort);
      } catch (e) {
        melde(ort, `Abbruch: ${String(e.message).split("\n")[0]}`);
      }
      await seite.close();
    }
    const kekse = await kontext.cookies();
    if (kekse.length) melde(`Browser bei ${breite} px`, `Cookies: ${kekse.map((k) => k.name).join(", ")}`);
    await kontext.close();
  }
  await pruefeWeiterleitungen(browser);
} finally {
  await browser.close();
}
await pruefeLinks();

console.log(`Klicktest: ${seiten.length} Seiten bei ${BREITEN.join(" und ")} px, ${rechner.length} Rechner mit ${zaehler.auswertungen} Auswertungen, ${zaehler.links} Links, ${zaehler.sprungziele} Sprungziele und ${zaehler.weiterleitungen} Weiterleitungen.`);
if (fehler.length) {
  // gleiche Meldungen zusammenfassen
  const nachText = new Map();
  for (const { ort, text } of fehler) nachText.set(text, [...(nachText.get(text) ?? []), ort]);
  console.error(`\n${fehler.length} Fehler, ${nachText.size} verschiedene:`);
  for (const [text, orte] of nachText) {
    const wo = orte.length > 3 ? `${orte.slice(0, 3).join("; ")} und ${orte.length - 3} weitere` : orte.join("; ");
    console.error(`- ${text}\n    ${wo}`);
  }
  process.exit(1);
}
console.log("Keine Fehler.");
