#!/usr/bin/env python3
"""Imports a norm table from normpipe as a set of norms of a norm calculator.

    python3 tools/import_normpipe.py NORM_TABLES.csv RUN_INFO.json \\
        --instrument data/norms/<instrument>.json --version <id> --scale <id> \\
        --id <source-id> --citation "…" [more details] [--insert | --output FILE]

For an instrument file with several normed scales (raw_score.scales), --scale
is given once per scale, with the ids of the scales in the file:
    --scale self --scale other

Inputs from a normpipe run (https://github.com/jzpsych/normpipe):
    norm_tables.csv   one row per version, scale, reference group (cell), and raw score
    run_info.json     version of normpipe, percentile-rank convention, interval level, N

The result is a set of norms (one entry in `sources`) in the format of the files
data/norms/*.json, with
    rows              raw score and T score per reference group
    interval          one interval per reference group, chosen with --interval:
                        integrated   T_int_lo/T_int_hi: measurement error and
                                     uncertainty of the norm values (default)
                        individual   T_cond_lo/T_cond_hi: measurement error with
                                     fixed norm values
                        none         point values only
                      The norm band T_lo/T_hi describes only the uncertainty of
                      the norm value, not the person, and is not imported.
    percentile_ranks  pctl_med in percent per reference group
    extrapolated      flag from normpipe (percentile rank below 0.5% or above 99.5%)

With several normed scales, the tables of each scale go to `scales.<id>`
(rows, percentile_ranks, extrapolated, the interval values, and the effective
group sizes as n_eff); the description, the reference groups, and the type of
interval apply to all scales. All scales of the instrument file are imported
together from the same run and must have the same reference groups.

Reference groups: The columns between `cell` and `raw` are the grouping
variables. Supported are gender (f/m, also w) and age groups in interval
notation ("[18,40)" becomes 18 to 39 years, "[65,Inf)" 65 years and older);
the cell "overall" becomes the total norms.

Raw scores: normpipe counts responses from 0. With `--shift auto` (the default),
the grid is shifted so that it matches the raw score range of the instrument;
both ends must match, otherwise the tool stops.

The site is bilingual: For every displayed text, the tool also writes the
English version (field_en). Texts of your own such as --title or --sample
therefore need their counterpart (--title-en, --sample-en).

Without --insert and --output, the set of norms is written to standard output.
With --insert, it is entered into the instrument file (a set of norms with the
same id is replaced).

Python standard library only.
"""
import argparse
import csv
import json
import math
import re
import sys
from pathlib import Path

GENDER_COLUMNS = {"gender", "sex", "geschlecht"}
AGE_COLUMNS = {"age_group", "age", "alter", "altersgruppe"}
GENDER_VALUES = {"f": "f", "w": "f", "female": "f", "weiblich": "f", "m": "m", "male": "m", "maennlich": "m", "männlich": "m"}
REFERENCE_ORDER = ["total", "gender", "age", "gender_age"]
# Intervals from normpipe: column abbreviation and how normpipe computes them (German, English)
INTERVALS = {
    "integrated": ("int",
                   "normpipe mischt dafür die A-posteriori-Verteilungen über Ziehungen der Itemparameter und der Normwerte.",
                   "normpipe mixes the posterior distributions over draws of the item parameters and the norm values."),
    "individual": ("cond",
                   "normpipe berechnet es bei festen Itemparametern und Normwerten aus der A-posteriori-Verteilung des Merkmals zum Summenwert (Populationsprior der Bezugsgruppe).",
                   "normpipe computes it with fixed item parameters and norm values from the posterior distribution of the trait given the sum score (population prior of the reference group)."),
}
TITLE = ("Normen mit normpipe", "Norms computed with normpipe")
METHOD = ("Bayesianische Normen, berechnet mit normpipe: Prozentränge und T-Werte je Bezugsgruppe "
          "als Median über Ziehungen eines bayesianischen Bootstraps (Dirichlet-Prior über die möglichen Rohwerte)",
          "Bayesian norms computed with normpipe: percentile ranks and T scores per reference group "
          "as the median over draws of a Bayesian bootstrap (Dirichlet prior over the possible raw scores)")


class InputError(Exception):
    pass


def number(text):
    t = (text or "").strip()
    if t in ("", "NA", "NaN", "nan", "null"):
        return None
    x = float(t)
    return x if math.isfinite(x) else None


def true(text):
    return (text or "").strip().upper() in ("TRUE", "T", "1", "JA")


def round_half_up(x, digits):
    if x is None:
        return None
    f = 10 ** digits
    r = math.floor(x * f + 0.5 + 1e-9) / f
    return int(r) if digits == 0 else r


def age_limits(text):
    """"[18,40)" -> [18, 39]; "[65,Inf)" -> [65, None]; whole years."""
    m = re.fullmatch(r"\s*([\[(])\s*(-?\d+|-Inf)\s*,\s*(\d+|Inf)\s*([\])])\s*", text or "")
    if not m:
        raise InputError(f"Age group not readable: {text!r}")
    left, a, b, right = m.groups()
    lower = None if a == "-Inf" else int(a) + (1 if left == "(" else 0)
    upper = None if b == "Inf" else int(b) - (1 if right == ")" else 0)
    return [lower, upper]


def age_name(age, english=False):
    lower, upper = age
    if lower is None and upper is None:
        return "all age groups" if english else "alle Altersgruppen"
    if upper is None:
        return f"{lower} years and older" if english else f"ab {lower} Jahre"
    if lower is None:
        return f"up to {upper} years" if english else f"bis {upper} Jahre"
    return f"{lower}–{upper} years" if english else f"{lower}–{upper} Jahre"


GENDER_NAMES = {"f": ("Frauen", "Women"), "m": ("Männer", "Men")}


def group_from_cell(cell, values, variables):
    """Group in the format of the norm files from a normpipe cell."""
    if cell == "overall":
        return {"id": "total", "name": "Gesamtstichprobe", "name_en": "Total sample"}, "total"
    gender = age = None
    for v in variables:
        w = (values.get(v) or "").strip()
        if w in ("", "NA"):
            continue
        if v in GENDER_COLUMNS:
            if w.lower() not in GENDER_VALUES:
                raise InputError(f"Gender not readable: {w!r} (cell {cell!r})")
            gender = GENDER_VALUES[w.lower()]
        elif v in AGE_COLUMNS:
            age = age_limits(w)
        else:
            raise InputError(f"Grouping variable {v!r} is not supported by the norm calculator (cell {cell!r}).")
    if gender and age:
        part = "_".join("x" if a is None else str(a) for a in age)
        de, en = GENDER_NAMES[gender]
        return {"id": f"{gender}_{part}", "name": f"{de}, {age_name(age)}", "name_en": f"{en}, {age_name(age, True)}",
                "gender": gender, "age": age}, "gender_age"
    if gender:
        de, en = GENDER_NAMES[gender]
        return {"id": gender, "name": de, "name_en": en, "gender": gender}, "gender"
    if age:
        part = "_".join("x" if a is None else str(a) for a in age)
        return {"id": f"a_{part}", "name": age_name(age), "name_en": age_name(age, True), "age": age}, "age"
    raise InputError(f"Cell {cell!r} has no group characteristics.")


def normed_scores(r):
    """Raw score definitions of the normed scores of an instrument file: the
    raw score itself, or one per scale in raw_score.scales (as normedScales in
    the calculator: the scale takes the shared fields of raw_score, and `items`
    becomes the number of its items)."""
    if "scales" not in r:
        return {None: r}
    shared = {k: v for k, v in r.items()
              if k not in ("scales", "label", "label_en", "explanation", "explanation_en", "sum_min", "sum_max")}
    return {s["id"]: {**shared, **s, "items": len(s["items"])} for s in r["scales"]}


def raw_score_range(r):
    """Smallest and largest raw score of the instrument (as sumRange in the calculator)."""
    if r["type"] == "mean":
        return r["item_min"], r["item_max"]
    return r.get("sum_min", r["items"] * r["item_min"]), r.get("sum_max", r["items"] * r["item_max"])


def read_table(path, version, scale):
    with open(path, newline="", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        header = reader.fieldnames or []
        rows = list(reader)
    for required in ("version", "scale", "cell", "raw", "pctl_med", "pctl_hi"):
        if required not in header:
            raise InputError(f"Column {required!r} is missing in {path}.")
    norm_scale = header[header.index("pctl_hi") + 1]
    if norm_scale != "T":
        raise InputError(f"Norm scale {norm_scale!r}: The norm calculator takes over T scores only.")
    variables = header[header.index("cell") + 1:header.index("raw")]
    selection = [z for z in rows if z["version"] == version and z["scale"] == scale]
    if not selection:
        pairs = sorted({(z["version"], z["scale"]) for z in rows})
        raise InputError(f"No rows for version {version!r} and scale {scale!r}. Available: "
                           + ", ".join(f"{v}/{s}" for v, s in pairs))
    return selection, variables, header


def bilingual(args, name, default=None):
    """(German, English) for a text of the set of norms; a text of your own needs both versions."""
    de, en = getattr(args, name), getattr(args, name + "_en")
    if de is None and en is None and default:
        return default
    if not de or not en:
        raise InputError(f"--{name} and --{name}-en belong together: The site is bilingual, "
                           "every displayed text needs a German and an English version.")
    return de, en


def build_table(args, scale, r):
    """Norm table of one scale of the run, in the coding of the raw score r."""
    selection, variables, header = read_table(args.table, args.version, scale)

    # Reference groups in the order of the table, total norms first
    groups, types, cells = [], set(), []
    for z in selection:
        if z["cell"] in cells:
            continue
        g, type_ = group_from_cell(z["cell"], z, variables)
        neff = number(z.get("n_eff"))
        if neff is not None:
            g["n_eff"] = round(neff)
        if any(x["id"] == g["id"] for x in groups):
            raise InputError(f"Two cells give the same group {g['id']!r}.")
        cells.append(z["cell"])
        groups.append(g)
        types.add(type_)
    order = sorted(range(len(groups)), key=lambda i: (groups[i]["id"] != "total", i))
    groups = [groups[i] for i in order]
    cells = [cells[i] for i in order]

    # Raw score grid and shift to the coding of the instrument
    grid = sorted({round(float(z["raw"]), 8) for z in selection})
    inst_min, inst_max = raw_score_range(r)
    if args.shift == "auto":
        lower, upper = inst_min - grid[0], inst_max - grid[-1]
        if abs(lower - upper) > 1e-6:
            span_np, span_inst = grid[-1] - grid[0], inst_max - inst_min
            hint = ""
            if r.get("items") and abs(span_np * r["items"] - span_inst) < 1e-6:
                hint = " The table seems to contain means; the instrument uses sums."
            elif r.get("items") and abs(span_np - span_inst * r["items"]) < 1e-6:
                hint = " The table seems to contain sums; the instrument uses means."
            raise InputError(f"Raw score range does not match: normpipe {grid[0]:g} to {grid[-1]:g}, "
                               f"instrument {inst_min:g} to {inst_max:g}.{hint}")
        shift = lower
    else:
        shift = float(args.shift)
        if grid[0] + shift < inst_min - 1e-6 or grid[-1] + shift > inst_max + 1e-6:
            raise InputError("The shifted raw scores lie outside the raw score range of the instrument.")

    index = {(z["cell"], round(float(z["raw"]), 8)): z for z in selection}
    d = args.decimals

    def column(z, name):
        return number(z.get(name)) if z is not None else None

    abbreviation = INTERVALS[args.interval][0] if args.interval in INTERVALS else None
    if abbreviation and f"T_{abbreviation}_lo" not in header:
        raise InputError(f"The table contains no interval {args.interval!r} (columns T_{abbreviation}_lo, T_{abbreviation}_hi).")

    rows, percentile_ranks, extrapolated, iv_values = [], [], [], []
    for raw in grid:
        row = [round(raw + shift, 6)]
        pr, ex, iv_row = [], [], []
        for c in cells:
            z = index.get((c, raw))
            row.append(round_half_up(column(z, "T"), d))
            p = column(z, "pctl_med")
            pr.append(None if p is None else round_half_up(100 * p, 1))
            ex.append(bool(z is not None and true(z.get("extrapolation"))))
            if abbreviation:
                lo, hi = column(z, f"T_{abbreviation}_lo"), column(z, f"T_{abbreviation}_hi")
                iv_row.append(None if lo is None or hi is None else [round_half_up(lo, d), round_half_up(hi, d)])
        rows.append(row)
        percentile_ranks.append(pr)
        extrapolated.append(ex)
        iv_values.append(iv_row)

    if abbreviation and all(w is None for row in iv_values for w in row):
        raise InputError(f"The interval {args.interval!r} is empty in the table (scale {scale!r}).")
    return {"groups": groups, "types": types, "rows": rows, "percentile_ranks": percentile_ranks,
            "extrapolated": extrapolated, "interval_values": iv_values if abbreviation else None,
            "normpipe": {"version": args.version, "scale": scale, "shift": shift}}


def build_source(args):
    run = json.loads(Path(args.run_info).read_text(encoding="utf-8"))
    instrument = json.loads(Path(args.instrument).read_text(encoding="utf-8"))
    scores = normed_scores(instrument["raw_score"])
    several = None not in scores
    if several:
        if sorted(args.scale) != sorted(scores):
            raise InputError(f"The instrument file has the scales {', '.join(scores)}; import all of them together "
                             f"(--scale {' --scale '.join(scores)}), not {', '.join(args.scale)}.")
        tables = {sid: build_table(args, sid, r) for sid, r in scores.items()}
    else:
        if len(args.scale) != 1:
            raise InputError("The instrument file has one normed score: give --scale once.")
        tables = {None: build_table(args, args.scale[0], scores[None])}

    first = next(iter(tables.values()))
    groups, types = first["groups"], first["types"]
    for sid, table in tables.items():
        if [g["id"] for g in table["groups"]] != [g["id"] for g in groups]:
            raise InputError(f"The scales have different reference groups ({sid!r}: "
                             f"{', '.join(g['id'] for g in table['groups'])}; "
                             f"{', '.join(g['id'] for g in groups)}).")

    _, explanation, explanation_en = INTERVALS.get(args.interval, (None, None, None))
    interval = None
    if first["interval_values"] is not None:
        probs = (run.get("uncertainty") or {}).get("probs") or [0.025, 0.975]
        interval = {"type": args.interval, "format": "bounds", "level": round(100 * (probs[1] - probs[0])),
                    "per_column": True, "values": first["interval_values"],
                    "explanation": explanation, "explanation_en": explanation_en}
    d = args.decimals

    convention = (run.get("uncertainty") or {}).get("pctl_convention")
    percentile_rank = convention if convention in ("midpoint", "cumulative") else None
    n = run.get("reference_n")
    created = [f"normpipe {run.get('normpipe_version', '?')} (https://github.com/jzpsych/normpipe)"]
    created_en = list(created)
    if run.get("format_version") is not None:
        created.append(f"Ausgabeformat {run['format_version']}")
        created_en.append(f"output format {run['format_version']}")
    config_hash = (run.get("instrument") or {}).get("configuration_hash")
    if config_hash:
        created.append(f"Konfiguration {config_hash[:12]}")
        created_en.append(f"configuration {config_hash[:12]}")
    if run.get("created"):
        created.append(f"erstellt {run['created']}")
        created_en.append(f"created {run['created']}")

    source = {
        "id": args.id,
        "type": "normpipe",
        "basis": "bayes",
    }
    if percentile_rank:
        source["percentile_rank"] = percentile_rank
    if isinstance(n, (int, float)):
        source["n"] = int(n)
    title, title_en = bilingual(args, "title", TITLE)
    source.update({"title": title, "title_en": title_en})
    if args.short:
        source["short"] = args.short
        if args.short_en:
            source["short_en"] = args.short_en
    else:
        source.update({"short": title, "short_en": title_en})
    source["citation"] = args.citation
    if args.location:
        source["location"], source["location_en"] = bilingual(args, "location")
    if args.sample:
        source["sample"], source["sample_en"] = bilingual(args, "sample")
    elif isinstance(n, (int, float)):
        source["sample"] = "Normstichprobe, N = " + f"{int(n):,}".replace(",", ".")
        source["sample_en"] = f"Norm sample, N = {int(n):,}"
    else:
        source.update({"sample": "Normstichprobe", "sample_en": "Norm sample"})
    method, method_en = bilingual(args, "method", METHOD)
    source.update({
        "score": "T",
        "score_decimals": d,
        "method": method,
        "method_en": method_en,
    })
    if args.note:
        source["note"], source["note_en"] = bilingual(args, "note")
    if any(r["type"] == "mean" for r in scores.values()):
        source["matching"] = "grid"
    source["reference_groups"] = [a for a in REFERENCE_ORDER if a in types]
    if not several:
        source.update({"groups": groups, "columns": [g["id"] for g in groups], "rows": first["rows"]})
        if interval:
            source["interval"] = interval
        source["percentile_ranks"] = first["percentile_ranks"]
        if any(any(z) for z in first["extrapolated"]):
            source["extrapolated"] = first["extrapolated"]
    else:
        # groups without sizes; the effective sizes differ between the scales
        source["groups"] = [{k: v for k, v in g.items() if k != "n_eff"} for g in groups]
        source["columns"] = [g["id"] for g in groups]
        if interval:
            source["interval"] = {k: v for k, v in interval.items() if k != "values"}
        source["scales"] = {}
        for sid, table in tables.items():
            part = {"rows": table["rows"]}
            if interval:
                part["interval"] = {"values": table["interval_values"]}
            part["percentile_ranks"] = table["percentile_ranks"]
            if any(any(z) for z in table["extrapolated"]):
                part["extrapolated"] = table["extrapolated"]
            n_eff = {g["id"]: g["n_eff"] for g in table["groups"] if "n_eff" in g}
            if n_eff:
                part["n_eff"] = n_eff
            part["normpipe"] = table["normpipe"]
            source["scales"][sid] = part
    source["created_with"] = ", ".join(created)
    source["created_with_en"] = ", ".join(created_en)
    if not several:
        source["normpipe"] = first["normpipe"]
    return instrument, source


def main(argv=None):
    p = argparse.ArgumentParser(description="Import a normpipe norm table as a set of norms")
    p.add_argument("table", help="norm_tables.csv from normpipe")
    p.add_argument("run_info", help="run_info.json from normpipe")
    p.add_argument("--instrument", required=True, help="data/norms/<instrument>.json")
    p.add_argument("--version", required=True, help="version (form) in normpipe, for example full")
    p.add_argument("--scale", required=True, action="append",
                   help="scale in normpipe, for example total; once per scale for files with several normed scales")
    p.add_argument("--id", required=True, help="id of the set of norms, for example normpipe")
    p.add_argument("--citation", required=True, help="full reference of the norms")
    p.add_argument("--title", help=f"title of the set of norms (default: {TITLE[0]})")
    p.add_argument("--short", help="short reference, for example Author et al. (2027)")
    p.add_argument("--short-en", help="English version of --short where it differs")
    p.add_argument("--location", help="where the table is found")
    p.add_argument("--sample", help="description of the norm sample")
    p.add_argument("--note", help="note on the set of norms")
    p.add_argument("--method", help="description of the method (default: Bayesian bootstrap with normpipe)")
    for name in ("title", "location", "sample", "note", "method"):
        p.add_argument(f"--{name}-en", help=f"English version of --{name}")
    p.add_argument("--interval", choices=["integrated", "individual", "none"], default="integrated",
                   help="interval of the set of norms: integrated (default), individual (with fixed norm values), or none")
    p.add_argument("--decimals", type=int, default=1, help="decimals of the T scores and interval bounds")
    p.add_argument("--shift", default="auto", help="raw score shift or auto")
    target = p.add_mutually_exclusive_group()
    target.add_argument("--insert", action="store_true", help="enter the set of norms into the instrument file")
    target.add_argument("--output", help="write the set of norms to this file")
    args = p.parse_args(argv)
    try:
        instrument, source = build_source(args)
    except InputError as e:
        print(f"Error: {e}", file=sys.stderr)
        return 1
    text = json.dumps(source, indent=1, ensure_ascii=False) + "\n"
    if args.insert:
        instrument["sources"] = [q for q in instrument["sources"] if q.get("id") != source["id"]] + [source]
        instrument.setdefault("format_version", 3)
        Path(args.instrument).write_text(json.dumps(instrument, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
        tables = list(source["scales"].values()) if "scales" in source else [source]
        scales = f", {len(tables)} scales" if "scales" in source else ""
        print(f"{args.instrument}: set of norms {source['id']!r} entered ({len(tables[0]['rows'])} raw scores, "
              f"{len(source['groups'])} reference groups{scales}, interval: {source.get('interval', {}).get('type', 'none')}).")
    elif args.output:
        Path(args.output).write_text(text, encoding="utf-8")
    else:
        sys.stdout.write(text)
    return 0


if __name__ == "__main__":
    sys.exit(main())
