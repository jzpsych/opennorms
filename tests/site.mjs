// Click test of the finished website.
//
// Opens every page of the sitemap (German pages and English pages under en/)
// and the error page at widths of 1280 and 390 pixels and checks:
//   - no script errors, console messages, or failed requests,
//   - no requests to other servers, no cookies, no browser storage,
//   - accessibility according to WCAG 2.2, levels A and AA (axe-core), with
//     the explanations expanded,
//   - no horizontal scroll bar, also not on phones and also not with a wide
//     system font,
//   - exactly one main heading per page,
//   - reachable internal links and existing link targets,
//   - the calculator overview and the instrument list link all pages, the
//     filters of the instrument list show the matching rows,
//   - every page exists in both languages, states its language, and the
//     language switch leads to the same page in the other language,
//   - no German words of the interface on English pages, except in references
//     and in sections marked as German.
// In every calculator the test fills in the example values and evaluates them.
// It then runs through every combination of norm source, reference group,
// gender, and interval type. Item entry, quick entry, and total score entry
// must give the same result.
//
// Run after `python3 tools/render.py` has built the folder _site:
//   (cd _site && python3 -m http.server 8000 --bind 127.0.0.1) &
//   node tests/site.mjs http://127.0.0.1:8000/
// Requires the npm packages playwright (with Chromium) and axe-core.

import { createRequire } from "node:module";
import { readFileSync } from "node:fs";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const AXE = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");

const BASE = new URL(process.argv[2] ?? "http://127.0.0.1:8000/");
const AXE_RULES = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const WIDTHS = [1280, 390];

const errors = []; // { place, text }
const report = (place, text) => errors.push({ place, text });
const counter = { evaluations: 0, links: 0, anchors: 0, redirects: 0 };

const links = new Map(); // address without fragment -> page on which the link is
const anchors = new Map(); // "path#target" -> page on which the link is
const ids = new Map(); // path -> existing ids
let SITE = null; // origin of the published website according to the sitemap

// --------------------------------------------------------------------------
// Addresses
// --------------------------------------------------------------------------

const own = (u) => u.origin === BASE.origin;

// English pages are under en/, all others are German
const language = (path) => (path.startsWith("en/") ? "en" : "de");
const withoutLanguage = (path) => path.replace(/^en\//, "");
// the same page in the other language; the error page leads to the English home page
const counterpart = (path) => (path === "404.html" ? "en/index.html" : language(path) === "en" ? withoutLanguage(path) : "en/" + path);

// redirect addresses of the published website to the test server
function local(address) {
  const u = new URL(address, BASE);
  if (SITE && u.origin === SITE) return new URL(u.pathname.replace(/^\//, "") + u.search + u.hash, BASE);
  return u;
}

function pathOf(u) {
  let p = u.pathname.slice(BASE.pathname.length);
  if (p === "" || p.endsWith("/")) p += "index.html";
  return decodeURIComponent(p);
}

async function pageList() {
  const response = await fetch(new URL("sitemap.xml", BASE));
  if (!response.ok) throw new Error(`sitemap.xml cannot be fetched (status ${response.status})`);
  const locations = [...(await response.text()).matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => new URL(m[1]));
  if (!locations.length) throw new Error("sitemap.xml lists no pages");
  SITE = locations[0].origin;
  return [...new Set(locations.map((u) => u.pathname.replace(/^\//, "")))].sort();
}

// --------------------------------------------------------------------------
// General checks
// --------------------------------------------------------------------------

async function open(context, path, width) {
  const page = await context.newPage();
  const place = `${path} at ${width} px`;
  page.on("console", (m) => {
    if (m.type() === "error" || m.type() === "warning") report(place, `Console (${m.type()}): ${m.text()}`);
  });
  page.on("pageerror", (e) => report(place, `Script error: ${e.message}`));
  page.on("requestfailed", (r) => {
    if (own(new URL(r.url()))) report(place, `Request failed: ${r.url()} (${r.failure()?.errorText ?? "no details"})`);
  });
  page.on("response", (r) => {
    if (r.status() >= 400) report(place, `Request with status ${r.status()}: ${r.url()}`);
  });
  await page.route("**/*", (route) => {
    const u = new URL(route.request().url());
    if (own(u)) return route.continue();
    report(place, `Request to another server: ${u.href}`);
    return route.abort("blockedbyclient");
  });
  const response = await page.goto(new URL(path, BASE).href, { waitUntil: "networkidle" });
  if (response?.status() !== 200) report(place, `Page responds with status ${response?.status() ?? "(no response)"}`);
  return { page, place };
}

// System fonts differ in width; on Linux computers it is often DejaVu Sans.
// The width check therefore runs twice: with the font that the browser chooses
// for the page and with a wide substitute font.
const WIDE_FONT = 'body, body * { font-family: "DejaVu Sans", Verdana, sans-serif !important; }';

function findOverflow() {
  const cw = document.documentElement.clientWidth;
  const sw = document.documentElement.scrollWidth;
  if (sw <= cw + 1) return null;
  const describe = (e) => e.tagName.toLowerCase() + (e.id ? "#" + e.id : "") + [...e.classList].map((k) => "." + k).join("");
  // content of an area with its own scroll bar does not widen the page
  const contained = (node) => {
    for (let a = node.parentElement; a && a !== document.body; a = a.parentElement) {
      if (getComputedStyle(a).overflowX !== "visible") return true;
    }
    return false;
  };
  const candidates = [...document.querySelectorAll("body *")].filter((e) => e.getBoundingClientRect().right > cw + 1 && !contained(e));
  const found = candidates.filter((e) => ![...e.children].some((k) => candidates.includes(k))).map(describe);
  // a long word can stick out of its block without any element getting wider
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let t = walker.nextNode(); t && found.length < 4; t = walker.nextNode()) {
    if (!t.textContent.trim() || contained(t)) continue;
    const range = document.createRange();
    range.selectNodeContents(t);
    if ([...range.getClientRects()].some((r) => r.right > cw + 1)) {
      found.push(`${describe(t.parentElement)} "${t.textContent.trim().slice(0, 60)}"`);
    }
  }
  return { sw, cw, found: found.slice(0, 4) };
}

async function checkWidth(page, place, when = "") {
  for (const font of ["", " with a wide font"]) {
    const style = font ? await page.addStyleTag({ content: WIDE_FONT }) : null;
    const tooWide = await page.evaluate(findOverflow);
    if (style) await style.evaluate((s) => s.remove());
    if (tooWide) {
      report(place, `Page${when} is${font} ${tooWide.sw} px wide instead of ${tooWide.cw} px (sticking out: ${tooWide.found.join(", ") || "not determined"})`);
      return;
    }
  }
}

async function checkStorage(page, place) {
  const s = await page.evaluate(() => ({
    cookie: document.cookie,
    keys: [
      ...Object.keys(localStorage).map((k) => "localStorage " + k),
      ...Object.keys(sessionStorage).map((k) => "sessionStorage " + k),
    ],
  }));
  if (s.cookie) report(place, `Cookie set: ${s.cookie}`);
  if (s.keys.length) report(place, `Browser storage used: ${s.keys.join(", ")}`);
}

async function checkLanguage(page, place, path) {
  const { lang, switches } = await page.evaluate(() => ({
    lang: document.documentElement.lang,
    switches: [...document.querySelectorAll("a.language-switch")].map((a) => a.href),
  }));
  if (!lang.startsWith(language(path))) report(place, `Language of the page "${lang}" instead of "${language(path)}"`);
  if (switches.length !== 1) {
    report(place, `${switches.length} language switches instead of one`);
    return;
  }
  const target = pathOf(local(switches[0]));
  if (target !== counterpart(path)) report(place, `The language switch leads to ${target} instead of ${counterpart(path)}`);
}

// words that only occur in an untranslated interface
const GERMAN = "\\b(Prozentrang|Prozentränge|Normgrundlage|Bezugsgruppe|Auswerten|Auswertung|Ergebnis|Normwert|Normwerte|Intervall|Gesamtwert|Summenwert|Mittelwert|Frauen|Männer|Jahre|Bitte|Seite|Eingabe)\\b";

async function checkGerman(page, place) {
  const found = await page.evaluate((source) => {
    const pattern = new RegExp(source, "g");
    const excluded = 'script, style, noscript, [lang^="de"], #references, .references, .reference';
    const words = new Set();
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let t = walker.nextNode(); t; t = walker.nextNode()) {
      if (t.parentElement?.closest(excluded)) continue;
      for (const m of t.textContent.matchAll(pattern)) words.add(m[0]);
    }
    return [...words];
  }, GERMAN);
  if (found.length) report(place, `German words on the English page: ${found.join(", ")}`);
}

async function checkAxe(page, place, when = "") {
  // At rest: no focus, mouse out of the way, transitions finished. Expand the
  // explanations so that their content is checked too.
  await page.mouse.move(0, 0);
  await page.evaluate(() => {
    document.activeElement?.blur?.();
    document.querySelectorAll("details:not([open])").forEach((d) => {
      d.open = true;
      d.dataset.clickTest = "1";
    });
  });
  await page.waitForTimeout(400);
  if (!(await page.evaluate(() => typeof window.axe === "object"))) await page.addScriptTag({ content: AXE });
  const result = await page.evaluate((rules) => window.axe.run(document, {
    runOnly: { type: "tag", values: rules }, resultTypes: ["violations"],
  }), AXE_RULES);
  for (const v of result.violations) {
    const targets = v.nodes.map((n) => n.target.join(" "));
    const more = targets.length > 3 ? ` and ${targets.length - 3} more` : "";
    const detail = v.nodes[0]?.any?.[0]?.message ?? v.nodes[0]?.all?.[0]?.message ?? "";
    report(place, `Accessibility${when}: ${v.id} (${v.impact}): ${v.help}. Affected: ${targets.slice(0, 3).join(" | ")}${more}${detail ? `. ${detail}` : ""}`);
  }
  await page.evaluate(() => document.querySelectorAll("details[data-click-test]").forEach((d) => {
    d.open = false;
    delete d.dataset.clickTest;
  }));
}

async function collectLinks(page, path) {
  const { references, present } = await page.evaluate(() => ({
    references: [
      ...[...document.querySelectorAll("a[href]")].map((a) => a.href),
      ...[...document.querySelectorAll("link[href]")].filter((l) => l.rel !== "preconnect" && l.rel !== "dns-prefetch").map((l) => l.href),
      ...[...document.querySelectorAll('meta[property="og:image"], meta[name="twitter:image"]')].map((m) => m.content),
      ...[...document.querySelectorAll("img[src], script[src], iframe[src]")].map((e) => e.src),
    ],
    present: [...document.querySelectorAll("[id], a[name]")].map((e) => e.id || e.getAttribute("name")),
  }));
  ids.set(path, new Set(present));
  const targets = new Set();
  for (const r of references) {
    let u;
    try { u = local(r); } catch { continue; }
    if (!own(u)) continue;
    const bare = new URL(u);
    bare.hash = "";
    targets.add(pathOf(bare));
    if (!links.has(bare.href)) links.set(bare.href, path);
    if (u.hash.length > 1) {
      const a = `${pathOf(u)}#${decodeURIComponent(u.hash.slice(1))}`;
      if (!anchors.has(a)) anchors.set(a, path);
    }
  }
  return targets;
}

const valuesOf = (page, name) => page.$$eval(`input[name="${name}"]:not([disabled])`, (el) => el.map((e) => e.value));

async function calculate(page, place, target, what) {
  await page.click(".calc-form .calc-button");
  try {
    await page.waitForSelector(`${target}:not([hidden])`, { timeout: 5000 });
  } catch {
    const messages = await page.$$eval(".calc-form .calc-error, .calc-form .calc-status", (el) => el.map((e) => e.textContent.trim()).filter(Boolean));
    report(place, `${what}: no result${messages.length ? ` (${messages.join("; ")})` : ""}`);
    return false;
  }
  counter.evaluations++;
  return true;
}

// --------------------------------------------------------------------------
// Calculators
// --------------------------------------------------------------------------

async function ready(page, path) {
  if (withoutLanguage(path) === "calculators/pid5.html") await page.waitForSelector("#pid5-calculator form");
  else await page.waitForSelector('.norm-calculator[data-ready="1"]');
}

async function evaluateExample(page, place, target) {
  await page.click('[data-action="example"]');
  await page.waitForSelector(`${target}:not([hidden])`);
  counter.evaluations++;
  if (!(await page.locator(`${target} .calc-example-tag`).count())) report(place, "Example evaluation without a note on the fictitious person");
}

async function checkNormCalculator(page, place) {
  const statistic = () => page.innerText("#nc-result .nc-statistic");
  await evaluateExample(page, place, "#nc-result");
  const example = await statistic();
  if (!/\d/.test(example)) report(place, `Example evaluation without a norm value: ${example.slice(0, 80)}`);

  if (await page.locator("[data-item]").count()) {
    const raw = (await page.locator("#nc-result tr.calc-total td.num").first().innerText()).trim();
    const responses = await page.$$eval("[data-item]", (el) => el.map((e) => e.value || ".").join(""));

    // a new evaluation empties the entry, the quick entry fills it again
    await page.click('[data-action="new"]');
    if (!(await page.locator("#nc-result").isHidden())) report(place, "\"New evaluation\" does not hide the result");
    const left = await page.$$eval("[data-item]", (el) => el.filter((e) => e.value !== "").length);
    if (left) report(place, `"New evaluation" leaves ${left} item responses in place`);
    await page.click("details.calc-quick > summary");
    await page.fill(".calc-quick-field", responses);
    await page.click('[data-action="quick"]');
    const taken = await page.$$eval("[data-item]", (el) => el.map((e) => e.value || ".").join(""));
    if (taken !== responses) report(place, "The quick entry does not transfer the responses unchanged");
    if (await calculate(page, place, "#nc-result", "Quick entry") && (await statistic()) !== example) {
      report(place, "The quick entry gives a different result than the item entry");
    }

    // enter the total score: for mean scales the sum of the item responses
    const sum = raw.match(/(?:Summe|Sum)\s+(\d+)/);
    await page.check('input[name="mode"][value="total"]');
    if (sum) await page.check('input[name="valueMode"][value="sum"]');
    await page.fill('input[name="value"]', sum ? sum[1] : raw);
    if (await calculate(page, place, "#nc-result", `Total score ${sum ? sum[1] : raw}`) && (await statistic()) !== example) {
      report(place, "The total score entry gives a different result than the item entry");
    }
  }

  // every combination of norm source, reference group, and gender; every norm
  // value comes with a percentile rank (converted for T scores or from the table)
  for (const source of await valuesOf(page, "source")) {
    await page.check(`input[name="source"][value="${source}"]`);
    for (const reference of await valuesOf(page, "reference")) {
      await page.check(`input[name="reference"][value="${reference}"]`);
      if (reference.includes("age")) await page.fill('input[name="age"]', "34");
      const genders = reference.includes("gender") ? await valuesOf(page, "gender") : [null];
      for (const g of genders) {
        if (g) await page.check(`input[name="gender"][value="${g}"]`);
        const what = [source, reference, g].filter(Boolean).join(", ");
        if (!(await calculate(page, place, "#nc-result", what))) continue;
        const text = await statistic();
        if (!/\d/.test(text)) report(place, `${what}: result without a norm value`);
        else if (!/Prozentrang|percentile rank/i.test(text)) report(place, `${what}: result without a percentile rank`);
      }
    }
  }
}

async function checkPid5(page, place) {
  await evaluateExample(page, place, "#calc-result");
  const rows = await page.locator("#calc-result table tbody tr").count();
  if (rows < 25) report(place, `The example evaluation shows only ${rows} table rows`);
  const head = await page.locator("#calc-result table thead").first().innerText();
  if (!/Prozentrang|percentile rank/i.test(head) || !/Intervall|interval/i.test(head)) report(place, `The result table does not state percentile rank and interval: ${head.replace(/\s+/g, " ")}`);
  for (const frame of await valuesOf(page, "frame")) {
    await page.check(`input[name="frame"][value="${frame}"]`);
    await calculate(page, place, "#calc-result", `Reference group ${frame}`);
  }
}

// --------------------------------------------------------------------------
// Overviews
// --------------------------------------------------------------------------

async function checkFilter(page, place) {
  await page.waitForSelector("#il-filter:not([hidden])");
  const visible = (key) => page.$$eval(".il-table tbody tr:not([hidden])", (rows, k) => rows.map((e) => e.dataset[k]), key);
  const all = await page.locator(".il-table tbody tr").count();
  for (const a of await page.$$eval("#il-area option", (o) => o.map((e) => e.value).filter(Boolean))) {
    await page.selectOption("#il-area", a);
    const rows = await visible("area");
    if (!rows.length || rows.some((x) => x !== a)) report(place, `The filter "${a}" shows the wrong rows`);
    const count = await page.innerText("#il-count");
    if (!count.startsWith(`${rows.length} `)) report(place, `The filter "${a}" shows ${rows.length} rows, the count reads "${count}"`);
  }
  await page.selectOption("#il-area", "");
  await page.check("#il-with-calculator");
  const withCalculator = await visible("calculator");
  if (!withCalculator.length || withCalculator.some((x) => x !== "yes")) report(place, "The filter \"only with norm calculator\" shows rows without a calculator");
  const label = await page.innerText('label[for="il-with-calculator"]');
  if (!label.includes(`(${withCalculator.length})`)) report(place, `"${label.trim()}" does not match ${withCalculator.length} rows with a calculator`);
  await page.uncheck("#il-with-calculator");
  if ((await page.locator(".il-table tbody tr:not([hidden])").count()) !== all) report(place, "Rows are missing without a filter");
}

// --------------------------------------------------------------------------
// Links
// --------------------------------------------------------------------------

// old addresses that redirect to the current pages (tools/redirects.json)
const REDIRECTS = JSON.parse(readFileSync(new URL("../tools/redirects.json", import.meta.url), "utf8"));

async function checkLinks() {
  for (const [address, source] of links) {
    if (Object.hasOwn(REDIRECTS.pages, withoutLanguage(pathOf(new URL(address))))) report(source, `Link to an old address that only redirects: ${pathOf(new URL(address))}`);
    let response = await fetch(address, { method: "HEAD" });
    if (response.status === 405 || response.status === 501) response = await fetch(address);
    if (response.status !== 200) report(source, `Broken link (status ${response.status}): ${pathOf(new URL(address))}`);
    counter.links++;
  }
  for (const [target, source] of anchors) {
    const hash = target.indexOf("#");
    const present = ids.get(target.slice(0, hash));
    if (!present) continue; // not a page of the sitemap, for example a PDF
    if (!present.has(target.slice(hash + 1))) report(source, `Link target missing: ${target}`);
    counter.anchors++;
  }
}

// Every old page address leads to the current page, with query and fragment.
// Files from renamed folders are forwarded by 404.html, which GitHub Pages
// serves for unknown addresses; the test server does not, so the test serves
// it for the old address itself.
async function checkRedirects(browser) {
  const context = await browser.newContext();
  context.setDefaultTimeout(10000);
  const page = await context.newPage();
  page.on("pageerror", (e) => report("redirects", `Script error: ${e.message}`));
  const prefixes = ["", "en/"];
  for (const prefix of prefixes) {
    for (const [old, current] of Object.entries(REDIRECTS.pages)) {
      const target = new URL(prefix + current + "?probe=1#probe", BASE).href;
      try {
        await page.goto(new URL(prefix + old + "?probe=1#probe", BASE).href, { waitUntil: "commit" });
        await page.waitForURL(target);
        counter.redirects++;
      } catch {
        report(prefix + old, `Does not redirect to ${prefix + current} (ends at ${pathOf(new URL(page.url()))})`);
      }
    }
  }
  const errorPage = await (await fetch(new URL("404.html", BASE))).text();
  for (const [oldFolder, newFolder] of Object.entries(REDIRECTS.folders)) {
    for (const prefix of prefixes) {
      // a file that the pages link to, under its old address
      const file = [...links.keys()].map((a) => pathOf(new URL(a))).find((p) => p.startsWith(prefix + newFolder));
      if (!file) {
        report("redirects", `No link into ${prefix + newFolder} to test the folder redirect with`);
        continue;
      }
      const old = prefix + oldFolder + file.slice((prefix + newFolder).length);
      let arrived = null;
      await page.route((u) => pathOf(u) === old, (r) => r.fulfill({ status: 404, contentType: "text/html; charset=utf-8", body: errorPage }));
      await page.route((u) => pathOf(u) === file, (r) => { arrived = pathOf(new URL(r.request().url())); return r.fulfill({ status: 200, contentType: "text/plain", body: "ok" }); });
      try {
        await page.goto(new URL(old, BASE).href, { waitUntil: "commit" });
        await page.waitForURL((u) => pathOf(u) === file);
      } catch { /* reported below */ }
      if (arrived === file) counter.redirects++;
      else report(old, `404.html does not forward to ${file}`);
      await page.unrouteAll();
    }
  }
  await context.close();
}

// --------------------------------------------------------------------------
// Run
// --------------------------------------------------------------------------

const pages = [...(await pageList()), "404.html"];
const calculators = pages.filter((p) => /^(en\/)?calculators\/.+\.html$/.test(p) && withoutLanguage(p) !== "calculators/index.html");
const instruments = pages.filter((p) => /^(en\/)?instruments\/.+\.html$/.test(p));
if (!calculators.length) report("sitemap.xml", "no calculator pages");
if (!pages.some((p) => language(p) === "en")) report("sitemap.xml", "no English pages");
for (const p of pages) {
  if (!pages.includes(counterpart(p))) report("sitemap.xml", `${p} is missing in the other language (${counterpart(p)})`);
}

const browser = await chromium.launch();
try {
  for (const width of WIDTHS) {
    const context = await browser.newContext({ viewport: { width, height: width > 600 ? 900 : 844 }, locale: "de-DE" });
    context.setDefaultTimeout(10000);
    for (const path of pages) {
      const { page, place } = await open(context, path, width);
      try {
        const isCalculator = calculators.includes(path);
        if (isCalculator) await ready(page, path);
        const h1 = await page.locator("h1").count();
        if (h1 !== 1) report(place, `${h1} main headings (h1) instead of one`);
        if (width === WIDTHS[0]) {
          const targets = await collectLinks(page, path);
          // overviews link all pages of their language
          const missing = (list) => list.filter((p) => language(p) === language(path) && !targets.has(p)).join(", ");
          if (withoutLanguage(path) === "calculators/index.html" && missing(calculators)) report(place, `The overview does not link: ${missing(calculators)}`);
          if (withoutLanguage(path) === "instruments.html" && missing(instruments)) report(place, `The list does not link: ${missing(instruments)}`);
          await checkLanguage(page, place, path);
        }
        await checkWidth(page, place);
        await checkAxe(page, place);
        if (withoutLanguage(path) === "instruments.html") await checkFilter(page, place);
        const isPid5 = withoutLanguage(path) === "calculators/pid5.html";
        if (isCalculator) {
          const target = isPid5 ? "#calc-result" : "#nc-result";
          if (width === WIDTHS[0]) {
            if (isPid5) await checkPid5(page, place);
            else await checkNormCalculator(page, place);
          } else {
            await evaluateExample(page, place, target);
          }
          await checkWidth(page, place, " with result");
          await checkAxe(page, place, " with result");
        }
        // after the evaluations, so that the results are checked too
        if (language(path) === "en" && width === WIDTHS[0]) await checkGerman(page, place);
        await checkStorage(page, place);
      } catch (e) {
        report(place, `Aborted: ${String(e.message).split("\n")[0]}`);
      }
      await page.close();
    }
    const cookies = await context.cookies();
    if (cookies.length) report(`Browser at ${width} px`, `Cookies: ${cookies.map((k) => k.name).join(", ")}`);
    await context.close();
  }
  await checkRedirects(browser);
} finally {
  await browser.close();
}
await checkLinks();

console.log(`Click test: ${pages.length} pages at ${WIDTHS.join(" and ")} px, ${calculators.length} calculators with ${counter.evaluations} evaluations, ${counter.links} links, ${counter.anchors} link targets, and ${counter.redirects} redirects.`);
if (errors.length) {
  // combine identical messages
  const byText = new Map();
  for (const { place, text } of errors) byText.set(text, [...(byText.get(text) ?? []), place]);
  console.error(`\n${errors.length} errors, ${byText.size} different:`);
  for (const [text, places] of byText) {
    const where = places.length > 3 ? `${places.slice(0, 3).join("; ")} and ${places.length - 3} more` : places.join("; ");
    console.error(`- ${text}\n    ${where}`);
  }
  process.exit(1);
}
console.log("No errors.");
