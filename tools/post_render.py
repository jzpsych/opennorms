#!/usr/bin/env python3
"""Post-processing after `quarto render`; registered as post-render in _quarto.yml.

With the module tabsets.js, Quarto creates an entry in localStorage on every
page ("quarto-persistent-tabsets-data"), even on pages without tabs. Open Norms
stores nothing in the browser. This script therefore replaces the browser
storage in the module with a store that only applies to the open page: tabs
keep working, only their selection is not remembered across pages.

If the module does not have the expected form, the script stops, so that
another Quarto version does not reintroduce the browser storage unnoticed.
The click test (tests/site.mjs) also checks every page.

Python standard library only.
"""
import os
import pathlib
import sys

MARK = "// Open Norms: store only for the open page, see tools/post_render.py"
REPLACEMENT = MARK + """
const localStorage = (() => {
  const store = new Map();
  return {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(k, String(v)); },
    removeItem: (k) => { store.delete(k); },
  };
})();
"""


def main():
    output = pathlib.Path(os.environ.get("QUARTO_PROJECT_OUTPUT_DIR", "_site"))
    file = output / "site_libs" / "quarto-html" / "tabsets" / "tabsets.js"
    if not file.exists():
        return  # partial render without libraries: nothing to do
    text = file.read_text(encoding="utf-8")
    if MARK in text:
        return
    if "window.localStorage" in text or "localStorage.setItem" not in text or "export function init" not in text:
        sys.exit(f"{file}: unexpected structure; please check how the module uses the browser storage.")
    file.write_text(REPLACEMENT + text, encoding="utf-8")


if __name__ == "__main__":
    main()
