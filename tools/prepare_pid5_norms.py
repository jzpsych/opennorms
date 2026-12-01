#!/usr/bin/env python3
"""Prepares the outputs of the PID-5 norm pipeline (stage X1) for the website.

    python3 tools/prepare_pid5_norms.py <folder-with-pipeline-outputs>

Expects in the input folder, per version (full, sf, bfplus_m, bf):
    norms_<version>.csv         total population and gender x age group
    norms_<version>_age.rds     age-specific norms (alternatively norms_<version>_age.csv)

Writes to data/pid5/norms/:
    norms_<version>.csv         copied unchanged (the published table stays the source)
    age_<version>.json          age-specific norms in compact form (see below)
    manifest.json               creation date and SHA-256 checksums of all files

Why the age-specific norms are converted: as a table they are too large for the
browser (PID-5: about 340,000 rows). One file per age would be small but would
reveal the age and gender of the assessed person in the server logs through the
requested address. The compact form contains all age and gender cells of a
version and is only loaded when someone chooses age-specific norms.

Format of age_<version>.json (lossless; the pipeline rounds all values to 1 or
4 decimal places):
    scales["<level>|<scale>"] = {
        "raw": [raw score grid],
        "T10":  {"f": [[T*10 per grid point] per age], "m": ...},
        "P10000": {"f": [[percentile*10000 ...] per age], "m": ...},
        "ok": {"f": [[first, last] non-extrapolated grid index per age], "m": ...}
    }

Python standard library only.
"""
import csv
import datetime
import hashlib
import json
import shutil
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from read_rds import read_data_frame  # noqa: E402

VERSIONS = ["full", "sf", "bfplus_m", "bf"]
TARGET = Path(__file__).resolve().parent.parent / "data" / "pid5" / "norms"


def read_age_norms(folder, version):
    rds = folder / ("norms_%s_age.rds" % version)
    table = folder / ("norms_%s_age.csv" % version)
    if table.exists():
        with open(table, encoding="utf-8") as f:
            rows = list(csv.DictReader(f))
        columns = {k: [row[k] for row in rows] for k in rows[0]}
        for k in ("age", "raw", "T", "pctl_med", "extrapolation"):
            columns[k] = [float(v) for v in columns[k]]
        return columns
    if rds.exists():
        return read_data_frame(rds)
    return None


def compact(columns, version):
    n = len(columns["raw"])
    ages = sorted({int(a) for a in columns["age"]})
    groups = {}
    for i in range(n):
        if columns["version"][i] != version:
            raise ValueError("Row %d belongs to version %s" % (i, columns["version"][i]))
        a = columns["age"][i]
        if float(a) != int(a):
            raise ValueError("Age that is not a whole number in row %d" % i)
        key = "%s|%s" % (columns["level"][i], columns["scale"][i])
        groups.setdefault(key, {}).setdefault((columns["gender"][i], int(a)), []).append(i)

    scales = {}
    for key, cells in groups.items():
        grid = None
        entry = {"raw": None, "T10": {}, "P10000": {}, "ok": {}}
        for g in ("f", "m"):
            t_all, p_all, ok_all = [], [], []
            for a in ages:
                idx = cells.get((g, a))
                if not idx:
                    raise ValueError("Missing cell %s %s %d" % (key, g, a))
                idx = sorted(idx, key=lambda i: columns["raw"][i])
                r = [columns["raw"][i] for i in idx]
                if grid is None:
                    grid = r
                elif r != grid:
                    raise ValueError("Raw score grid of %s differs between cells" % key)
                t, p, ok = [], [], []
                for k, i in enumerate(idx):
                    t10, p4 = round(columns["T"][i] * 10), round(columns["pctl_med"][i] * 10000)
                    # lossless? (the pipeline rounds T to 1 and percentiles to 4 decimal places)
                    if t10 / 10 != columns["T"][i] or p4 / 10000 != columns["pctl_med"][i]:
                        raise ValueError("Value cannot be encoded losslessly: %s %s %d" % (key, g, a))
                    t.append(t10)
                    p.append(p4)
                    if not columns["extrapolation"][i]:
                        ok.append(k)
                if ok and ok != list(range(ok[0], ok[-1] + 1)):
                    raise ValueError("Non-extrapolated values are not contiguous: %s" % key)
                t_all.append(t)
                p_all.append(p)
                ok_all.append([ok[0], ok[-1]] if ok else None)
            entry["T10"][g], entry["P10000"][g], entry["ok"][g] = t_all, p_all, ok_all
        for r in grid:
            if float("%.4f" % r) != r:
                raise ValueError("Raw score %r is not rounded to 4 decimal places" % r)
        entry["raw"] = [float("%.4f" % r) for r in grid]
        scales[key] = entry
    return {"format": "pid5-age-norms-1", "version": version, "ages": ages,
            "genders": ["f", "m"], "scales": scales}


def checksum(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    folder = Path(sys.argv[1])
    TARGET.mkdir(parents=True, exist_ok=True)
    files = {}
    for v in VERSIONS:
        source = folder / ("norms_%s.csv" % v)
        if not source.exists():
            sys.exit("Missing: %s" % source)
        shutil.copyfile(source, TARGET / source.name)
        files[source.name] = checksum(TARGET / source.name)
        age = read_age_norms(folder, v)
        if age is None:
            print("Note: no age-specific norms found for %s." % v)
            continue
        target = TARGET / ("age_%s.json" % v)
        target.write_text(json.dumps(compact(age, v), separators=(",", ":")), encoding="utf-8")
        files[target.name] = checksum(target)
        print("%-22s %6.1f MB" % (target.name, target.stat().st_size / 1e6))
    manifest = {
        "created": datetime.date.today().isoformat(),
        "source": ("Zimmermann, J., Kerber, A., Kemper, C. J., & Weweck, K. (2026). Getting the Personality "
                   "Inventory for DSM-5 ready for clinical practice: Population-representative norms that "
                   "embrace uncertainty (Version 2) [Preprint]. https://doi.org/10.31234/osf.io/5hm43_v2"),
        "archive": "https://doi.org/10.5281/zenodo.22280403",
        "license": "CC BY 4.0",
        "files": files,
    }
    (TARGET / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=1), encoding="utf-8")
    print("Done. Files in", TARGET)


if __name__ == "__main__":
    main()
