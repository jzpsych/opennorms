#!/usr/bin/env python3
"""Builds the website in German and English.

    python3 tools/render.py

1. German version: `quarto render` in the project folder, result in _site/.
2. English version: the project is copied to a temporary folder. There, every
   English sister file replaces its German version, for example index.en.qmd
   the file index.qmd, _listing-instruments.en.ejs the template
   _listing-instruments.ejs, and assets/og-image.en.png the preview image.
   `quarto render --profile en` (settings in _quarto-en.yml) builds the English
   website from it, which goes to _site/en/. Every page and every included file
   needs an English sister; only the error page 404.qmd is bilingual and exists
   once.
3. Post-processing of the finished pages:
   - a language switch in the header that leads to the same page in the other
     language,
   - links <link rel="alternate" hreflang="…"> for search engines,
   - one sitemap.xml for both languages,
   - redirect pages at old addresses (tools/redirects.json).

The program quarto is found through the environment variable QUARTO, otherwise
through the search path.

Python standard library only.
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

ROOT = Path(__file__).resolve().parent.parent
OUTPUT = ROOT / "_site"
SITE = "https://opennorms.org"
DO_NOT_COPY = shutil.ignore_patterns(".git", "_site", ".quarto", "node_modules", "__pycache__", "*.quarto_ipynb")
SISTER = re.compile(r"^(?P<stem>.+)\.en(?P<suffix>\.[A-Za-z0-9]+)$")
# source files that need an English sister
TRANSLATED = (".qmd", ".ejs")
# bilingual, exists only once
ONLY_ONCE = {"404.qmd"}
NAVBAR_TOOLS = re.compile(r'<div class="quarto-navbar-tools">\s*</div>')

SWITCH = {
    # language of the page: (target language, label, short label for phones)
    "de": ("en", "English", "EN"),
    "en": ("de", "Deutsch", "DE"),
}


class BuildError(Exception):
    pass


def quarto():
    program = os.environ.get("QUARTO") or shutil.which("quarto")
    if not program:
        raise BuildError("quarto was not found; give its path in the environment variable QUARTO.")
    return program


def render(folder, *arguments):
    result = subprocess.run([quarto(), "render", *arguments], cwd=folder)
    if result.returncode:
        raise BuildError(f"quarto render {' '.join(arguments)} failed (folder {folder}).")


# --------------------------------------------------------------------------
# English version
# --------------------------------------------------------------------------

def source_files(folder):
    """All files of the project, without output, intermediate files, and .git."""
    files = []
    for root, folder_names, names in os.walk(folder):
        skip = DO_NOT_COPY(root, folder_names + names)
        folder_names[:] = [n for n in folder_names if n not in skip]
        files += [Path(root) / n for n in names if n not in skip]
    return files


def sisters(folder):
    """{German file: English sister}; an error if a sister is missing."""
    files = source_files(folder)
    pairs = {}
    for p in files:
        m = SISTER.match(p.name)
        if m:
            pairs[p.with_name(m["stem"] + m["suffix"])] = p
    missing = sorted(
        p.relative_to(folder).as_posix() for p in files
        if p.suffix in TRANSLATED and not SISTER.match(p.name)
        and p not in pairs and p.relative_to(folder).as_posix() not in ONLY_ONCE
    )
    if missing:
        raise BuildError("English version missing for: " + ", ".join(missing)
                         + ". Please add one file each with .en before the suffix, for example page.en.qmd.")
    return pairs


def insert_sisters(folder):
    """Replaces every German file in the copy with its English sister."""
    pairs = sisters(folder)
    for german, english in pairs.items():
        os.replace(english, german)
    for name in ONLY_ONCE:
        (folder / name).unlink(missing_ok=True)
    return len(pairs)


def render_english():
    with tempfile.TemporaryDirectory(prefix="opennorms-en-") as tmp:
        copy = Path(tmp) / "project"
        shutil.copytree(ROOT, copy, ignore=DO_NOT_COPY)
        n = insert_sisters(copy)
        render(copy, "--profile", "en")
        target = OUTPUT / "en"
        if target.exists():
            shutil.rmtree(target)
        shutil.move(str(copy / "_site"), str(target))
    return n


# --------------------------------------------------------------------------
# Post-processing
# --------------------------------------------------------------------------

def pages(folder, without=None):
    """Paths of the HTML pages relative to folder, without the subfolder `without`."""
    found = []
    for p in folder.rglob("*.html"):
        rel = p.relative_to(folder).as_posix()
        if without and rel.startswith(without + "/"):
            continue
        if rel.startswith("site_libs/"):
            continue
        found.append(rel)
    return sorted(found)


def language_switch(language, href):
    # on phones only the short form is visible; screen readers read both
    target, text, short = SWITCH[language]
    return (f'<a class="language-switch" href="{href}" hreflang="{target}" lang="{target}">'
            f'<span class="language-switch-short">{short}</span> <span class="language-switch-name">{text}</span></a>')


def alternates(de, en):
    return ("\n"
            f'<link rel="alternate" hreflang="de" href="{SITE}/{de}">\n'
            f'<link rel="alternate" hreflang="en" href="{SITE}/en/{en}">\n'
            f'<link rel="alternate" hreflang="x-default" href="{SITE}/{de}">\n')


def process(file, language, href, hreflang):
    text = file.read_text(encoding="utf-8")
    if 'class="language-switch"' in text:
        raise BuildError(f"{file}: language switch already present; please render again.")
    text, n = NAVBAR_TOOLS.subn(lambda m: m.group(0).replace("</div>", language_switch(language, href) + "\n</div>"), text)
    if n != 1:
        raise BuildError(f"{file}: header not built as expected ({n} navbar tool areas instead of one).")
    if hreflang:
        if text.count("</head>") != 1:
            raise BuildError(f"{file}: no unique </head>.")
        text = text.replace("</head>", hreflang + "</head>")
    file.write_text(text, encoding="utf-8")


def post_process():
    de = pages(OUTPUT, without="en")
    en = pages(OUTPUT / "en")
    pairs = 0
    for p in de:
        if p == "404.html":
            # the error page appears at any address: absolute path
            process(OUTPUT / p, "de", "/en/index.html", None)
            continue
        counterpart = p if p in en else "index.html"
        href = posixpath.relpath("en/" + counterpart, posixpath.dirname(p) or ".")
        process(OUTPUT / p, "de", href, alternates(p, p) if p in en else None)
        pairs += p in en
    for p in en:
        counterpart = p if p in de else "index.html"
        href = posixpath.relpath(counterpart, posixpath.dirname("en/" + p))
        process(OUTPUT / "en" / p, "en", href, alternates(p, p) if p in de else None)

    # one sitemap for both languages; robots.txt of the main version points to it
    sitemap = OUTPUT / "sitemap.xml"
    en_sitemap = OUTPUT / "en" / "sitemap.xml"
    entries = re.findall(r"<url>.*?</url>", en_sitemap.read_text(encoding="utf-8"), re.S)
    wrong = [e for e in entries if f"<loc>{SITE}/en/" not in e]
    if not entries or wrong:
        raise BuildError("The English sitemap has no or unexpected entries.")
    text = sitemap.read_text(encoding="utf-8")
    if text.count("</urlset>") != 1:
        raise BuildError("sitemap.xml is not built as expected.")
    sitemap.write_text(text.replace("</urlset>", "\n".join(entries) + "\n</urlset>"), encoding="utf-8")
    en_sitemap.unlink()
    (OUTPUT / "en" / "robots.txt").unlink(missing_ok=True)
    return len(de), len(en), pairs


def without_norming():
    """The folder norming/ does not belong on the website: locally it holds raw data."""
    for folder in (OUTPUT / "norming", OUTPUT / "en" / "norming"):
        if folder.exists():
            raise BuildError(f"{folder} contains files from norming/; the patterns under "
                             "resources in _quarto.yml must not match this folder.")


# --------------------------------------------------------------------------
# Redirects from old addresses (tools/redirects.json)
# --------------------------------------------------------------------------

REDIRECTS = ROOT / "tools" / "redirects.json"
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
            source, target = OUTPUT / prefix / old, OUTPUT / prefix / new
            if not target.exists():
                raise BuildError(f"{REDIRECTS.name}: {prefix}{old} should redirect to {prefix}{new}, which does not exist.")
            if source.exists():
                raise BuildError(f"{REDIRECTS.name}: {prefix}{old} is a page of the site and cannot be a redirect.")
            relative = posixpath.relpath(new, posixpath.dirname(old) or ".")
            canonical = f"{SITE}/{prefix}{new}"
            source.parent.mkdir(parents=True, exist_ok=True)
            source.write_text(REDIRECT_PAGE.format(
                lang=lang, canonical=html.escape(canonical), target=html.escape(relative),
                target_js=json.dumps(relative), text=MOVED[lang]), encoding="utf-8")
            count += 1
    page = OUTPUT / "404.html"
    text = page.read_text(encoding="utf-8")
    if text.count("</body>") != 1:
        raise BuildError("404.html has no unique </body>.")
    script = FOLDER_FALLBACK.format(folders=json.dumps(config["folders"]))
    page.write_text(text.replace("</body>", script + "</body>"), encoding="utf-8")
    return count


def main():
    try:
        # report missing sisters before the first version is built
        sisters(ROOT)
        render(ROOT)
        n = render_english()
        de, en, pairs = post_process()
        without_norming()
        redirected = redirects()
    except BuildError as e:
        print(f"Error: {e}", file=sys.stderr)
        return 1
    print(f"Website built: {de} German and {en} English pages ({n} English sister files), "
          f"{pairs} pages linked in both languages, {redirected} redirects from old addresses.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
