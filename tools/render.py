#!/usr/bin/env python3
"""Erzeugt die Website auf Deutsch und Englisch.

    python3 tools/render.py

1. Deutsche Fassung: `quarto render` im Projektordner, Ergebnis in _site/.
2. Englische Fassung: Das Projekt wird in einen temporären Ordner kopiert. Dort
   ersetzt jede englische Schwesterdatei ihre deutsche Fassung, etwa
   index.en.qmd die Datei index.qmd, _listing-instruments.en.ejs die Vorlage
   _listing-instruments.ejs und assets/og-image.en.png das Vorschaubild.
   `quarto render --profile en` (Einstellungen in _quarto-en.yml) erzeugt
   daraus die englische Website, die nach _site/en/ kommt. Jede Seite und jede
   eingebundene Datei braucht eine englische Schwester; nur die Fehlerseite
   404.qmd ist zweisprachig und gibt es einmal.
3. Nacharbeit an den fertigen Seiten:
   - ein Sprachumschalter in der Kopfzeile, der zur selben Seite in der
     anderen Sprache führt,
   - Verweise <link rel="alternate" hreflang="…"> für Suchmaschinen,
   - eine gemeinsame sitemap.xml für beide Sprachen.

Das Programm quarto wird über die Umgebungsvariable QUARTO gefunden, sonst über
den Suchpfad.

Nur Python-Standardbibliothek.
"""
import html
import json
import os
import posixpath
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

WURZEL = Path(__file__).resolve().parent.parent
AUSGABE = WURZEL / "_site"
SITE = "https://opennorms.org"
NICHT_KOPIEREN = shutil.ignore_patterns(".git", "_site", ".quarto", "node_modules", "__pycache__", "*.quarto_ipynb")
SCHWESTER = re.compile(r"^(?P<stamm>.+)\.en(?P<endung>\.[A-Za-z0-9]+)$")
# Quelldateien, die eine englische Schwester brauchen
UEBERSETZT = (".qmd", ".ejs")
# zweisprachig, nur einmal vorhanden
NUR_EINMAL = {"404.qmd"}
WERKZEUGLEISTE = re.compile(r'<div class="quarto-navbar-tools">\s*</div>')

UMSCHALTER = {
    # Sprache der Seite: (Zielsprache, Beschriftung, kurze Beschriftung fürs Telefon)
    "de": ("en", "English", "EN"),
    "en": ("de", "Deutsch", "DE"),
}


class Fehler(Exception):
    pass


def quarto():
    programm = os.environ.get("QUARTO") or shutil.which("quarto")
    if not programm:
        raise Fehler("quarto wurde nicht gefunden; den Pfad in der Umgebungsvariable QUARTO angeben.")
    return programm


def rendern(ordner, *argumente):
    ergebnis = subprocess.run([quarto(), "render", *argumente], cwd=ordner)
    if ergebnis.returncode:
        raise Fehler(f"quarto render {' '.join(argumente)} ist fehlgeschlagen (Ordner {ordner}).")


# --------------------------------------------------------------------------
# Englische Fassung
# --------------------------------------------------------------------------

def quelldateien(ordner):
    """Alle Dateien des Projekts, ohne Ausgabe, Zwischenstände und .git."""
    dateien = []
    for wurzel, ordnernamen, namen in os.walk(ordner):
        weg = NICHT_KOPIEREN(wurzel, ordnernamen + namen)
        ordnernamen[:] = [n for n in ordnernamen if n not in weg]
        dateien += [Path(wurzel) / n for n in namen if n not in weg]
    return dateien


def schwestern(ordner):
    """{deutsche Datei: englische Schwester}; Fehler, wenn eine Schwester fehlt."""
    dateien = quelldateien(ordner)
    paare = {}
    for p in dateien:
        m = SCHWESTER.match(p.name)
        if m:
            paare[p.with_name(m["stamm"] + m["endung"])] = p
    fehlend = sorted(
        p.relative_to(ordner).as_posix() for p in dateien
        if p.suffix in UEBERSETZT and not SCHWESTER.match(p.name)
        and p not in paare and p.relative_to(ordner).as_posix() not in NUR_EINMAL
    )
    if fehlend:
        raise Fehler("Englische Fassung fehlt für: " + ", ".join(fehlend)
                     + ". Bitte je eine Datei mit .en vor der Endung anlegen, etwa seite.en.qmd.")
    return paare


def schwestern_einsetzen(ordner):
    """Ersetzt in der Kopie jede deutsche Datei durch ihre englische Schwester."""
    paare = schwestern(ordner)
    for deutsch, englisch in paare.items():
        os.replace(englisch, deutsch)
    for name in NUR_EINMAL:
        (ordner / name).unlink(missing_ok=True)
    return len(paare)


def englisch_rendern():
    with tempfile.TemporaryDirectory(prefix="opennorms-en-") as tmp:
        kopie = Path(tmp) / "projekt"
        shutil.copytree(WURZEL, kopie, ignore=NICHT_KOPIEREN)
        n = schwestern_einsetzen(kopie)
        rendern(kopie, "--profile", "en")
        ziel = AUSGABE / "en"
        if ziel.exists():
            shutil.rmtree(ziel)
        shutil.move(str(kopie / "_site"), str(ziel))
    return n


# --------------------------------------------------------------------------
# Nacharbeit
# --------------------------------------------------------------------------

def seiten(ordner, ohne=None):
    """Pfade der HTML-Seiten relativ zu ordner, ohne den Unterordner `ohne`."""
    liste = []
    for p in ordner.rglob("*.html"):
        rel = p.relative_to(ordner).as_posix()
        if ohne and rel.startswith(ohne + "/"):
            continue
        if rel.startswith("site_libs/"):
            continue
        liste.append(rel)
    return sorted(liste)


def umschalter(sprache, href):
    # Am Telefon ist nur die Kurzform zu sehen; Vorlesesoftware liest beide
    ziel, text, kurz = UMSCHALTER[sprache]
    return (f'<a class="sprachwahl" href="{href}" hreflang="{ziel}" lang="{ziel}">'
            f'<span class="sprachwahl-kurz">{kurz}</span> <span class="sprachwahl-name">{text}</span></a>')


def alternativen(de, en):
    return ("\n"
            f'<link rel="alternate" hreflang="de" href="{SITE}/{de}">\n'
            f'<link rel="alternate" hreflang="en" href="{SITE}/en/{en}">\n'
            f'<link rel="alternate" hreflang="x-default" href="{SITE}/{de}">\n')


def bearbeite(datei, sprache, href, hreflang):
    text = datei.read_text(encoding="utf-8")
    if 'class="sprachwahl"' in text:
        raise Fehler(f"{datei}: Sprachumschalter schon vorhanden; bitte neu rendern.")
    text, n = WERKZEUGLEISTE.subn(lambda m: m.group(0).replace("</div>", umschalter(sprache, href) + "\n</div>"), text)
    if n != 1:
        raise Fehler(f"{datei}: Kopfzeile nicht wie erwartet aufgebaut ({n} Werkzeugleisten statt einer).")
    if hreflang:
        if text.count("</head>") != 1:
            raise Fehler(f"{datei}: kein eindeutiges </head>.")
        text = text.replace("</head>", hreflang + "</head>")
    datei.write_text(text, encoding="utf-8")


def nacharbeit():
    de = seiten(AUSGABE, ohne="en")
    en = seiten(AUSGABE / "en")
    paare = 0
    for p in de:
        if p == "404.html":
            # Die Fehlerseite erscheint unter beliebigen Adressen: absoluter Pfad
            bearbeite(AUSGABE / p, "de", "/en/index.html", None)
            continue
        gegen = p if p in en else "index.html"
        href = posixpath.relpath("en/" + gegen, posixpath.dirname(p) or ".")
        bearbeite(AUSGABE / p, "de", href, alternativen(p, p) if p in en else None)
        paare += p in en
    for p in en:
        gegen = p if p in de else "index.html"
        href = posixpath.relpath(gegen, posixpath.dirname("en/" + p))
        bearbeite(AUSGABE / "en" / p, "en", href, alternativen(p, p) if p in de else None)

    # Eine Sitemap für beide Sprachen; robots.txt der Hauptfassung verweist darauf
    karte = AUSGABE / "sitemap.xml"
    en_karte = AUSGABE / "en" / "sitemap.xml"
    eintraege = re.findall(r"<url>.*?</url>", en_karte.read_text(encoding="utf-8"), re.S)
    falsch = [e for e in eintraege if f"<loc>{SITE}/en/" not in e]
    if not eintraege or falsch:
        raise Fehler("Die englische Sitemap hat keine oder unerwartete Einträge.")
    text = karte.read_text(encoding="utf-8")
    if text.count("</urlset>") != 1:
        raise Fehler("sitemap.xml ist nicht wie erwartet aufgebaut.")
    karte.write_text(text.replace("</urlset>", "\n".join(eintraege) + "\n</urlset>"), encoding="utf-8")
    en_karte.unlink()
    (AUSGABE / "en" / "robots.txt").unlink(missing_ok=True)
    return len(de), len(en), paare


def ohne_normierung():
    """Der Ordner norming/ gehört nicht auf die Website: Lokal liegen dort Rohdaten."""
    for ordner in (AUSGABE / "norming", AUSGABE / "en" / "norming"):
        if ordner.exists():
            raise Fehler(f"{ordner} enthält Dateien aus norming/; die Muster unter "
                         "resources in _quarto.yml dürfen diesen Ordner nicht treffen.")


# --------------------------------------------------------------------------
# Redirects from old addresses (tools/redirects.json)
# --------------------------------------------------------------------------

REDIRECTS = WURZEL / "tools" / "redirects.json"
REDIRECT_PAGE = """<!DOCTYPE html>
<html lang="{lang}">
<head>
<meta charset="utf-8">
<title>Open Norms</title>
<meta name="robots" content="noindex">
<link rel="canonical" href="{canonical}">
<meta http-equiv="refresh" content="0; url={target}">
<script>location.replace({target_js} + location.search + location.hash);</script>
</head>
<body>
<p>{text} <a href="{target}">{canonical}</a></p>
</body>
</html>
"""
MOVED = {"de": "Diese Seite ist umgezogen:", "en": "This page has moved:"}
# GitHub Pages serves 404.html for every unknown address; this script forwards
# files from renamed folders, such as questionnaires linked from elsewhere.
FOLDER_FALLBACK = """<script>
(function () {{
  var folders = {folders};
  var path = location.pathname.replace(/^\\//, "");
  var lang = path.indexOf("en/") === 0 ? "en/" : "";
  var rest = path.slice(lang.length);
  for (var old in folders) {{
    if (rest.indexOf(old) === 0) {{
      location.replace("/" + lang + folders[old] + rest.slice(old.length) + location.search + location.hash);
      return;
    }}
  }}
}})();
</script>
"""


def redirects():
    """Writes a redirect page for every old page address, in both languages."""
    config = json.loads(REDIRECTS.read_text(encoding="utf-8"))
    count = 0
    for prefix, lang in (("", "de"), ("en/", "en")):
        for old, new in config["pages"].items():
            source, target = AUSGABE / prefix / old, AUSGABE / prefix / new
            if not target.exists():
                raise Fehler(f"{REDIRECTS.name}: {prefix}{old} should redirect to {prefix}{new}, which does not exist.")
            if source.exists():
                raise Fehler(f"{REDIRECTS.name}: {prefix}{old} is a page of the site and cannot be a redirect.")
            relative = posixpath.relpath(new, posixpath.dirname(old) or ".")
            canonical = f"{SITE}/{prefix}{new}"
            source.parent.mkdir(parents=True, exist_ok=True)
            source.write_text(REDIRECT_PAGE.format(
                lang=lang, canonical=html.escape(canonical), target=html.escape(relative),
                target_js=json.dumps(relative), text=MOVED[lang]), encoding="utf-8")
            count += 1
    page = AUSGABE / "404.html"
    text = page.read_text(encoding="utf-8")
    if text.count("</body>") != 1:
        raise Fehler("404.html has no unique </body>.")
    script = FOLDER_FALLBACK.format(folders=json.dumps(config["folders"]))
    page.write_text(text.replace("</body>", script + "</body>"), encoding="utf-8")
    return count


def main():
    try:
        # fehlende Schwestern melden, bevor die erste Fassung entsteht
        schwestern(WURZEL)
        rendern(WURZEL)
        n = englisch_rendern()
        de, en, paare = nacharbeit()
        ohne_normierung()
        umgeleitet = redirects()
    except Fehler as e:
        print(f"Fehler: {e}", file=sys.stderr)
        return 1
    print(f"Website erzeugt: {de} deutsche und {en} englische Seiten ({n} englische Schwesterdateien), "
          f"{paare} Seiten in beiden Sprachen verknüpft, {umgeleitet} Weiterleitungen von alten Adressen.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
