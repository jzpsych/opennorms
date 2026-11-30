#!/usr/bin/env python3
"""Nacharbeit nach `quarto render`; in _quarto.yml als post-render eingetragen.

Quarto legt mit dem Modul tabsets.js auf jeder Seite einen Eintrag in
localStorage an ("quarto-persistent-tabsets-data"), auch auf Seiten ohne
Reiter. Open Norms speichert nichts im Browser. Dieses Skript ersetzt deshalb
im Modul den Browserspeicher durch eine Ablage, die nur für die geöffnete
Seite gilt: Reiter funktionieren weiter, ihre Auswahl wird nur nicht über
Seiten hinweg gemerkt.

Hat das Modul nicht die erwartete Form, bricht das Skript ab, damit eine
andere Quarto-Version den Browserspeicher nicht unbemerkt wieder einführt.
Der Klicktest (tests/klicktest.mjs) prüft zusätzlich jede Seite.

Nur Python-Standardbibliothek.
"""
import os
import pathlib
import sys

MARKE = "// Open Norms: Ablage nur für die geöffnete Seite, siehe werkzeuge/nach_dem_rendern.py"
ERSATZ = MARKE + """
const localStorage = (() => {
  const ablage = new Map();
  return {
    getItem: (k) => (ablage.has(k) ? ablage.get(k) : null),
    setItem: (k, v) => { ablage.set(k, String(v)); },
    removeItem: (k) => { ablage.delete(k); },
  };
})();
"""


def main():
    ausgabe = pathlib.Path(os.environ.get("QUARTO_PROJECT_OUTPUT_DIR", "_site"))
    datei = ausgabe / "site_libs" / "quarto-html" / "tabsets" / "tabsets.js"
    if not datei.exists():
        return  # Teilrendern ohne Bibliotheken: nichts zu tun
    text = datei.read_text(encoding="utf-8")
    if MARKE in text:
        return
    if "window.localStorage" in text or "localStorage.setItem" not in text or "export function init" not in text:
        sys.exit(f"{datei}: unerwarteter Aufbau; bitte prüfen, wie das Modul den Browserspeicher nutzt.")
    datei.write_text(ERSATZ + text, encoding="utf-8")


if __name__ == "__main__":
    main()
