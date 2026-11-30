#!/usr/bin/env python3
"""Bereitet die Ausgaben der PID-5-Normpipeline (Stufe X1) für die Website auf.

    python3 werkzeuge/normen_vorbereiten.py <ordner-mit-pipeline-ausgaben>

Erwartet im Eingabeordner je Version (full, sf, bfplus_m, bf):
    norms_<version>.csv         Gesamtbevölkerung und Geschlecht x Altersgruppe
    norms_<version>_age.rds     altersgenaue Normen (alternativ norms_<version>_age.csv)

Schreibt nach daten/pid5/normen/:
    norms_<version>.csv         unverändert kopiert (die publizierte Tabelle bleibt Quelle)
    alter_<version>.json        altersgenaue Normen in kompakter Form (siehe unten)
    manifest.json               Erzeugungsdatum und SHA-256-Prüfsummen aller Dateien

Warum die altersgenauen Normen umgewandelt werden: Als Tabelle sind sie für den
Browser zu groß (PID-5: rund 340.000 Zeilen). Eine Datei pro Alter wäre klein,
würde aber Alter und Geschlecht der ausgewerteten Person über die abgerufene
Adresse in den Server-Protokollen sichtbar machen. Die kompakte Form enthält alle
Alters- und Geschlechtszellen einer Version und wird nur geladen, wenn jemand
altersgenaue Normen wählt.

Format von alter_<version>.json (verlustfrei, alle Werte sind in der Pipeline auf
1 bzw. 4 Dezimalstellen gerundet):
    skalen["<level>|<scale>"] = {
        "raw": [Rohwertraster],
        "T10":  {"f": [[T*10 je Rasterpunkt] je Alter], "m": ...},
        "P10000": {"f": [[Perzentil*10000 ...] je Alter], "m": ...},
        "ok": {"f": [[erster, letzter] nicht extrapolierter Rasterindex je Alter], "m": ...}
    }

Nur Python-Standardbibliothek.
"""
import csv
import datetime
import hashlib
import json
import shutil
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from rds_lesen import lies_datenrahmen  # noqa: E402

VERSIONEN = ["full", "sf", "bfplus_m", "bf"]
ZIEL = Path(__file__).resolve().parent.parent / "daten" / "pid5" / "normen"


def lies_altersnormen(ordner, version):
    rds = ordner / ("norms_%s_age.rds" % version)
    tab = ordner / ("norms_%s_age.csv" % version)
    if tab.exists():
        with open(tab, encoding="utf-8") as f:
            zeilen = list(csv.DictReader(f))
        spalten = {k: [z[k] for z in zeilen] for k in zeilen[0]}
        for k in ("age", "raw", "T", "pctl_med", "extrapolation"):
            spalten[k] = [float(v) for v in spalten[k]]
        return spalten
    if rds.exists():
        return lies_datenrahmen(rds)
    return None


def kompakt(spalten, version):
    n = len(spalten["raw"])
    alter = sorted({int(a) for a in spalten["age"]})
    gruppen = {}
    for i in range(n):
        if spalten["version"][i] != version:
            raise ValueError("Zeile %d gehört zu Version %s" % (i, spalten["version"][i]))
        a = spalten["age"][i]
        if float(a) != int(a):
            raise ValueError("Nicht ganzzahliges Alter in Zeile %d" % i)
        schluessel = "%s|%s" % (spalten["level"][i], spalten["scale"][i])
        gruppen.setdefault(schluessel, {}).setdefault((spalten["gender"][i], int(a)), []).append(i)

    skalen = {}
    for schluessel, zellen in gruppen.items():
        raster = None
        eintrag = {"raw": None, "T10": {}, "P10000": {}, "ok": {}}
        for g in ("f", "m"):
            t_alle, p_alle, ok_alle = [], [], []
            for a in alter:
                idx = zellen.get((g, a))
                if not idx:
                    raise ValueError("Fehlende Zelle %s %s %d" % (schluessel, g, a))
                idx = sorted(idx, key=lambda i: spalten["raw"][i])
                r = [spalten["raw"][i] for i in idx]
                if raster is None:
                    raster = r
                elif r != raster:
                    raise ValueError("Rohwertraster von %s unterscheidet sich zwischen Zellen" % schluessel)
                t, p, ok = [], [], []
                for k, i in enumerate(idx):
                    t10, p4 = round(spalten["T"][i] * 10), round(spalten["pctl_med"][i] * 10000)
                    # verlustfrei? (Pipeline rundet T auf 1, Perzentile auf 4 Dezimalstellen)
                    if t10 / 10 != spalten["T"][i] or p4 / 10000 != spalten["pctl_med"][i]:
                        raise ValueError("Wert nicht verlustfrei kodierbar: %s %s %d" % (schluessel, g, a))
                    t.append(t10)
                    p.append(p4)
                    if not spalten["extrapolation"][i]:
                        ok.append(k)
                if ok and ok != list(range(ok[0], ok[-1] + 1)):
                    raise ValueError("Nicht extrapolierte Werte sind nicht zusammenhängend: %s" % schluessel)
                t_alle.append(t)
                p_alle.append(p)
                ok_alle.append([ok[0], ok[-1]] if ok else None)
            eintrag["T10"][g], eintrag["P10000"][g], eintrag["ok"][g] = t_alle, p_alle, ok_alle
        for r in raster:
            if float("%.4f" % r) != r:
                raise ValueError("Rohwert %r ist nicht auf 4 Dezimalstellen gerundet" % r)
        eintrag["raw"] = [float("%.4f" % r) for r in raster]
        skalen[schluessel] = eintrag
    return {"format": "pid5-altersnormen-1", "version": version, "alter": alter,
            "geschlechter": ["f", "m"], "skalen": skalen}


def pruefsumme(pfad):
    return hashlib.sha256(Path(pfad).read_bytes()).hexdigest()


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    ordner = Path(sys.argv[1])
    ZIEL.mkdir(parents=True, exist_ok=True)
    dateien = {}
    for v in VERSIONEN:
        quelle = ordner / ("norms_%s.csv" % v)
        if not quelle.exists():
            sys.exit("Fehlt: %s" % quelle)
        shutil.copyfile(quelle, ZIEL / quelle.name)
        dateien[quelle.name] = pruefsumme(ZIEL / quelle.name)
        alt = lies_altersnormen(ordner, v)
        if alt is None:
            print("Hinweis: keine altersgenauen Normen für %s gefunden." % v)
            continue
        ziel = ZIEL / ("alter_%s.json" % v)
        ziel.write_text(json.dumps(kompakt(alt, v), separators=(",", ":")), encoding="utf-8")
        dateien[ziel.name] = pruefsumme(ziel)
        print("%-22s %6.1f MB" % (ziel.name, ziel.stat().st_size / 1e6))
    manifest = {
        "erzeugt": datetime.date.today().isoformat(),
        "quelle": ("Zimmermann, J., Kerber, A., Kemper, C. J., & Weweck, K. (2026). Getting the Personality "
                   "Inventory for DSM-5 ready for clinical practice: Population-representative norms that "
                   "embrace uncertainty (Version 2) [Preprint]. https://doi.org/10.31234/osf.io/5hm43_v2"),
        "archiv": "https://doi.org/10.5281/zenodo.22280403",
        "lizenz": "CC BY 4.0",
        "dateien": dateien,
    }
    (ZIEL / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=1), encoding="utf-8")
    print("Fertig. Dateien in", ZIEL)


if __name__ == "__main__":
    main()
