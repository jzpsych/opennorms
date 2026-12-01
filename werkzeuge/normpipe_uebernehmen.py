#!/usr/bin/env python3
"""Übernimmt eine Normtabelle aus normpipe als Normgrundlage eines Normrechners.

    python3 werkzeuge/normpipe_uebernehmen.py NORM_TABLES.csv RUN_INFO.json \\
        --instrument daten/normen/<instrument>.json --version <id> --skala <id> \\
        --id <quellen-id> --zitation "…" [weitere Angaben] [--einfuegen | --ausgabe DATEI]

Eingaben aus einem normpipe-Lauf (https://github.com/jzpsych/normpipe):
    norm_tables.csv   eine Zeile je Version, Skala, Bezugsgruppe (cell) und Rohwert
    run_info.json     Version von normpipe, Prozentrangkonvention, Intervallniveau, N

Ergebnis ist eine Normgrundlage (ein Eintrag in `quellen`) im Format der Dateien
daten/normen/*.json, mit
    zeilen        Rohwert und T-Wert je Bezugsgruppe
    intervall     ein Intervall je Bezugsgruppe, gewählt mit --intervall:
                    integriert   T_int_lo/T_int_hi: Messungenauigkeit und
                                 Unsicherheit der Normwerte (Standard)
                    individuell  T_cond_lo/T_cond_hi: Messungenauigkeit bei
                                 festen Normwerten
                    keines       nur Punktwerte
                  Das Normband T_lo/T_hi beschreibt nur die Unsicherheit des
                  Normwerts, nicht die Person, und wird nicht übernommen.
    prozentraenge pctl_med in Prozent je Bezugsgruppe
    extrapoliert  Marke von normpipe (Prozentrang unter 0,5 % oder über 99,5 %)

Bezugsgruppen: Die Spalten zwischen `cell` und `raw` sind die Gruppenvariablen.
Unterstützt sind Geschlecht (f/m, auch w) und Altersgruppen in Intervallschreibweise
("[18,40)" wird zu 18 bis 39 Jahren, "[65,Inf)" zu ab 65 Jahren); die Zelle
"overall" wird zur Gesamtnorm.

Rohwerte: normpipe zählt die Antworten ab 0. Mit `--verschiebung auto` (Standard)
wird das Raster so verschoben, dass es zum Rohwertbereich des Instruments passt;
beide Enden müssen dabei übereinstimmen, sonst bricht das Werkzeug ab.

Die Website ist zweisprachig: Zu jedem angezeigten Text schreibt das Werkzeug
auch die englische Fassung (Feld_en). Eigene Texte wie --titel oder --stichprobe
brauchen deshalb ihr Gegenstück (--titel-en, --stichprobe-en).

Ohne --einfuegen und --ausgabe wird die Normgrundlage auf die Standardausgabe
geschrieben. Mit --einfuegen wird sie in die Instrumentdatei eingetragen (eine
Grundlage mit derselben id wird ersetzt).

Nur Python-Standardbibliothek.
"""
import argparse
import csv
import json
import math
import re
import sys
from pathlib import Path

GESCHLECHT_SPALTEN = {"gender", "sex", "geschlecht"}
ALTER_SPALTEN = {"age_group", "age", "alter", "altersgruppe"}
GESCHLECHT_WERTE = {"f": "w", "w": "w", "female": "w", "weiblich": "w", "m": "m", "male": "m", "maennlich": "m", "männlich": "m"}
ART_REIHENFOLGE = ["gesamt", "geschlecht", "alter", "geschlecht_alter"]
# Intervalle aus normpipe: Spaltenkürzel und wie normpipe sie berechnet (deutsch, englisch)
INTERVALLE = {
    "integriert": ("int",
                   "normpipe mischt dafür die A-posteriori-Verteilungen über Ziehungen der Itemparameter und der Normwerte.",
                   "normpipe mixes the posterior distributions over draws of the item parameters and the norm values."),
    "individuell": ("cond",
                    "normpipe berechnet es bei festen Itemparametern und Normwerten aus der A-posteriori-Verteilung des Merkmals zum Summenwert (Populationsprior der Bezugsgruppe).",
                    "normpipe computes it with fixed item parameters and norm values from the posterior distribution of the trait given the sum score (population prior of the reference group)."),
}
TITEL = ("Normen mit normpipe", "Norms computed with normpipe")
METHODE = ("Bayesianische Normen, berechnet mit normpipe: Prozentränge und T-Werte je Bezugsgruppe "
           "als Median über Ziehungen eines bayesianischen Bootstraps (Dirichlet-Prior über die möglichen Rohwerte)",
           "Bayesian norms computed with normpipe: percentile ranks and T scores per reference group "
           "as the median over draws of a Bayesian bootstrap (Dirichlet prior over the possible raw scores)")


class Fehler(Exception):
    pass


def zahl(text):
    t = (text or "").strip()
    if t in ("", "NA", "NaN", "nan", "null"):
        return None
    x = float(t)
    return x if math.isfinite(x) else None


def wahr(text):
    return (text or "").strip().upper() in ("TRUE", "T", "1", "JA")


def runde(x, stellen):
    if x is None:
        return None
    f = 10 ** stellen
    r = math.floor(x * f + 0.5 + 1e-9) / f
    return int(r) if stellen == 0 else r


def altersgrenzen(text):
    """"[18,40)" -> [18, 39]; "[65,Inf)" -> [65, None]; ganze Jahre."""
    m = re.fullmatch(r"\s*([\[(])\s*(-?\d+|-Inf)\s*,\s*(\d+|Inf)\s*([\])])\s*", text or "")
    if not m:
        raise Fehler(f"Altersgruppe nicht lesbar: {text!r}")
    links, a, b, rechts = m.groups()
    von = None if a == "-Inf" else int(a) + (1 if links == "(" else 0)
    bis = None if b == "Inf" else int(b) - (1 if rechts == ")" else 0)
    return [von, bis]


def altersname(alter, englisch=False):
    von, bis = alter
    if von is None and bis is None:
        return "all age groups" if englisch else "alle Altersgruppen"
    if bis is None:
        return f"{von} years and older" if englisch else f"ab {von} Jahre"
    if von is None:
        return f"up to {bis} years" if englisch else f"bis {bis} Jahre"
    return f"{von}–{bis} years" if englisch else f"{von}–{bis} Jahre"


GESCHLECHT_NAMEN = {"w": ("Frauen", "Women"), "m": ("Männer", "Men")}


def gruppe_aus_zelle(zelle, werte, variablen):
    """Gruppe im Format der Normdateien aus einer normpipe-Zelle."""
    if zelle == "overall":
        return {"id": "gesamt", "name": "Gesamtstichprobe", "name_en": "Total sample"}, "gesamt"
    geschlecht = alter = None
    for v in variablen:
        w = (werte.get(v) or "").strip()
        if w in ("", "NA"):
            continue
        if v in GESCHLECHT_SPALTEN:
            if w.lower() not in GESCHLECHT_WERTE:
                raise Fehler(f"Geschlecht nicht lesbar: {w!r} (Zelle {zelle!r})")
            geschlecht = GESCHLECHT_WERTE[w.lower()]
        elif v in ALTER_SPALTEN:
            alter = altersgrenzen(w)
        else:
            raise Fehler(f"Gruppenvariable {v!r} wird vom Normrechner nicht unterstützt (Zelle {zelle!r}).")
    if geschlecht and alter:
        teil = "_".join("x" if a is None else str(a) for a in alter)
        de, en = GESCHLECHT_NAMEN[geschlecht]
        return {"id": f"{geschlecht}_{teil}", "name": f"{de}, {altersname(alter)}", "name_en": f"{en}, {altersname(alter, True)}",
                "geschlecht": geschlecht, "alter": alter}, "geschlecht_alter"
    if geschlecht:
        de, en = GESCHLECHT_NAMEN[geschlecht]
        return {"id": geschlecht, "name": de, "name_en": en, "geschlecht": geschlecht}, "geschlecht"
    if alter:
        teil = "_".join("x" if a is None else str(a) for a in alter)
        return {"id": f"a_{teil}", "name": altersname(alter), "name_en": altersname(alter, True), "alter": alter}, "alter"
    raise Fehler(f"Zelle {zelle!r} hat keine Gruppenmerkmale.")


def rohwertbereich(r):
    """Kleinster und größter Rohwert des Instruments (wie summenbereich im Rechner)."""
    if r["art"] == "mittelwert":
        return r["item_min"], r["item_max"]
    return r.get("summe_min", r["items"] * r["item_min"]), r.get("summe_max", r["items"] * r["item_max"])


def lies_tabelle(pfad, version, skala):
    with open(pfad, newline="", encoding="utf-8") as f:
        leser = csv.DictReader(f)
        kopf = leser.fieldnames or []
        zeilen = list(leser)
    for pflicht in ("version", "scale", "cell", "raw", "pctl_med", "pctl_hi"):
        if pflicht not in kopf:
            raise Fehler(f"Spalte {pflicht!r} fehlt in {pfad}.")
    nn = kopf[kopf.index("pctl_hi") + 1]
    if nn != "T":
        raise Fehler(f"Normskala {nn!r}: Der Normrechner übernimmt bisher nur T-Werte.")
    variablen = kopf[kopf.index("cell") + 1:kopf.index("raw")]
    auswahl = [z for z in zeilen if z["version"] == version and z["scale"] == skala]
    if not auswahl:
        paare = sorted({(z["version"], z["scale"]) for z in zeilen})
        raise Fehler(f"Keine Zeilen für Version {version!r} und Skala {skala!r}. Vorhanden: "
                     + ", ".join(f"{v}/{s}" for v, s in paare))
    return auswahl, variablen, kopf


def zweisprachig(args, name, standard=None):
    """(deutsch, englisch) zu einem Text der Normgrundlage; ein eigener Text braucht beide Fassungen."""
    de, en = getattr(args, name), getattr(args, name + "_en")
    if de is None and en is None and standard:
        return standard
    if not de or not en:
        raise Fehler(f"--{name} und --{name}-en gehören zusammen: Die Website ist zweisprachig, "
                     "jeder angezeigte Text braucht eine deutsche und eine englische Fassung.")
    return de, en


def baue_quelle(args):
    auswahl, variablen, kopf = lies_tabelle(args.tabelle, args.version, args.skala)
    lauf = json.loads(Path(args.laufinfo).read_text(encoding="utf-8"))
    instrument = json.loads(Path(args.instrument).read_text(encoding="utf-8"))
    r = instrument["rohwert"]

    # Bezugsgruppen in der Reihenfolge der Tabelle, Gesamtnorm zuerst
    gruppen, arten, zellen = [], set(), []
    for z in auswahl:
        if z["cell"] in zellen:
            continue
        g, art = gruppe_aus_zelle(z["cell"], z, variablen)
        neff = zahl(z.get("n_eff"))
        if neff is not None:
            g["n_eff"] = round(neff)
        if any(x["id"] == g["id"] for x in gruppen):
            raise Fehler(f"Zwei Zellen ergeben dieselbe Gruppe {g['id']!r}.")
        zellen.append(z["cell"])
        gruppen.append(g)
        arten.add(art)
    reihenfolge = sorted(range(len(gruppen)), key=lambda i: (gruppen[i]["id"] != "gesamt", i))
    gruppen = [gruppen[i] for i in reihenfolge]
    zellen = [zellen[i] for i in reihenfolge]

    # Rohwertraster und Verschiebung auf die Kodierung des Instruments
    raster = sorted({round(float(z["raw"]), 8) for z in auswahl})
    inst_min, inst_max = rohwertbereich(r)
    if args.verschiebung == "auto":
        unten, oben = inst_min - raster[0], inst_max - raster[-1]
        if abs(unten - oben) > 1e-6:
            spanne_np, spanne_inst = raster[-1] - raster[0], inst_max - inst_min
            tipp = ""
            if r.get("items") and abs(spanne_np * r["items"] - spanne_inst) < 1e-6:
                tipp = " Die Tabelle scheint Mittelwerte zu enthalten, das Instrument rechnet mit Summen."
            elif r.get("items") and abs(spanne_np - spanne_inst * r["items"]) < 1e-6:
                tipp = " Die Tabelle scheint Summen zu enthalten, das Instrument rechnet mit Mittelwerten."
            raise Fehler(f"Rohwertbereich passt nicht: normpipe {raster[0]:g} bis {raster[-1]:g}, "
                         f"Instrument {inst_min:g} bis {inst_max:g}.{tipp}")
        verschiebung = unten
    else:
        verschiebung = float(args.verschiebung)
        if raster[0] + verschiebung < inst_min - 1e-6 or raster[-1] + verschiebung > inst_max + 1e-6:
            raise Fehler("Die verschobenen Rohwerte liegen außerhalb des Rohwertbereichs des Instruments.")

    index = {(z["cell"], round(float(z["raw"]), 8)): z for z in auswahl}
    d = args.dezimalen

    def spalte(z, name):
        return zahl(z.get(name)) if z is not None else None

    kuerzel, erklaerung, erklaerung_en = INTERVALLE.get(args.intervall, (None, None, None))
    if kuerzel and f"T_{kuerzel}_lo" not in kopf:
        raise Fehler(f"Die Tabelle enthält kein Intervall {args.intervall!r} (Spalten T_{kuerzel}_lo, T_{kuerzel}_hi).")

    zeilen, prozentraenge, extrapoliert, iv_werte = [], [], [], []
    for roh in raster:
        zeile = [round(roh + verschiebung, 6)]
        pr, ex, iv_zeile = [], [], []
        for c in zellen:
            z = index.get((c, roh))
            zeile.append(runde(spalte(z, "T"), d))
            p = spalte(z, "pctl_med")
            pr.append(None if p is None else runde(100 * p, 1))
            ex.append(bool(z is not None and wahr(z.get("extrapolation"))))
            if kuerzel:
                lo, hi = spalte(z, f"T_{kuerzel}_lo"), spalte(z, f"T_{kuerzel}_hi")
                iv_zeile.append(None if lo is None or hi is None else [runde(lo, d), runde(hi, d)])
        zeilen.append(zeile)
        prozentraenge.append(pr)
        extrapoliert.append(ex)
        iv_werte.append(iv_zeile)

    intervall = None
    if kuerzel:
        if all(w is None for zeile in iv_werte for w in zeile):
            raise Fehler(f"Das Intervall {args.intervall!r} ist in der Tabelle leer.")
        probs = (lauf.get("uncertainty") or {}).get("probs") or [0.025, 0.975]
        intervall = {"typ": args.intervall, "art": "grenzen", "niveau": round(100 * (probs[1] - probs[0])),
                     "je_spalte": True, "werte": iv_werte, "erklaerung": erklaerung, "erklaerung_en": erklaerung_en}

    konvention = (lauf.get("uncertainty") or {}).get("pctl_convention")
    prozentrang = {"midpoint": "mitte", "cumulative": "kumulativ"}.get(konvention)
    n = lauf.get("reference_n")
    erzeugt = [f"normpipe {lauf.get('normpipe_version', '?')} (https://github.com/jzpsych/normpipe)"]
    erzeugt_en = list(erzeugt)
    if lauf.get("format_version") is not None:
        erzeugt.append(f"Ausgabeformat {lauf['format_version']}")
        erzeugt_en.append(f"output format {lauf['format_version']}")
    hashwert = (lauf.get("instrument") or {}).get("configuration_hash")
    if hashwert:
        erzeugt.append(f"Konfiguration {hashwert[:12]}")
        erzeugt_en.append(f"configuration {hashwert[:12]}")
    if lauf.get("created"):
        erzeugt.append(f"erstellt {lauf['created']}")
        erzeugt_en.append(f"created {lauf['created']}")

    quelle = {
        "id": args.id,
        "art": "normpipe",
        "grundlage": "bayes",
    }
    if prozentrang:
        quelle["prozentrang"] = prozentrang
    if isinstance(n, (int, float)):
        quelle["n"] = int(n)
    titel, titel_en = zweisprachig(args, "titel", TITEL)
    quelle.update({"titel": titel, "titel_en": titel_en})
    if args.kurz:
        quelle["kurz"] = args.kurz
        if args.kurz_en:
            quelle["kurz_en"] = args.kurz_en
    else:
        quelle.update({"kurz": titel, "kurz_en": titel_en})
    quelle["zitation"] = args.zitation
    if args.fundstelle:
        quelle["fundstelle"], quelle["fundstelle_en"] = zweisprachig(args, "fundstelle")
    if args.stichprobe:
        quelle["stichprobe"], quelle["stichprobe_en"] = zweisprachig(args, "stichprobe")
    elif isinstance(n, (int, float)):
        quelle["stichprobe"] = "Normstichprobe, N = " + f"{int(n):,}".replace(",", ".")
        quelle["stichprobe_en"] = f"Norm sample, N = {int(n):,}"
    else:
        quelle.update({"stichprobe": "Normstichprobe", "stichprobe_en": "Norm sample"})
    methode, methode_en = zweisprachig(args, "methode", METHODE)
    quelle.update({
        "kennwert": "T",
        "dezimalen_kennwert": d,
        "methode": methode,
        "methode_en": methode_en,
    })
    if args.hinweis:
        quelle["hinweis"], quelle["hinweis_en"] = zweisprachig(args, "hinweis")
    if r["art"] == "mittelwert":
        quelle["abgleich"] = "raster"
    quelle.update({
        "bezugsgruppen": [a for a in ART_REIHENFOLGE if a in arten],
        "gruppen": gruppen,
        "spalten": [g["id"] for g in gruppen],
        "zeilen": zeilen,
    })
    if intervall:
        quelle["intervall"] = intervall
    quelle["prozentraenge"] = prozentraenge
    if any(any(z) for z in extrapoliert):
        quelle["extrapoliert"] = extrapoliert
    quelle["erzeugt_mit"] = ", ".join(erzeugt)
    quelle["erzeugt_mit_en"] = ", ".join(erzeugt_en)
    quelle["normpipe"] = {"version": args.version, "skala": args.skala, "verschiebung": verschiebung}
    return instrument, quelle


def main(argv=None):
    p = argparse.ArgumentParser(description="normpipe-Normtabelle als Normgrundlage übernehmen")
    p.add_argument("tabelle", help="norm_tables.csv aus normpipe")
    p.add_argument("laufinfo", help="run_info.json aus normpipe")
    p.add_argument("--instrument", required=True, help="daten/normen/<instrument>.json")
    p.add_argument("--version", required=True, help="Version (Fassung) in normpipe, etwa full")
    p.add_argument("--skala", required=True, help="Skala in normpipe, etwa total")
    p.add_argument("--id", required=True, help="id der Normgrundlage, etwa normpipe")
    p.add_argument("--zitation", required=True, help="vollständige Quellenangabe der Normen")
    p.add_argument("--titel", help=f"Titel der Normgrundlage (Standard: {TITEL[0]})")
    p.add_argument("--kurz", help="Kurzbeleg, etwa Autorin et al. (2027)")
    p.add_argument("--kurz-en", help="englische Fassung von --kurz, wenn sie abweicht")
    p.add_argument("--fundstelle")
    p.add_argument("--stichprobe")
    p.add_argument("--hinweis")
    p.add_argument("--methode", help="Beschreibung des Verfahrens (Standard: bayesianischer Bootstrap mit normpipe)")
    for name in ("titel", "fundstelle", "stichprobe", "hinweis", "methode"):
        p.add_argument(f"--{name}-en", help=f"englische Fassung von --{name}")
    p.add_argument("--intervall", choices=["integriert", "individuell", "keines"], default="integriert",
                   help="Intervall der Normgrundlage: integriert (Standard), individuell (bei festen Normwerten) oder keines")
    p.add_argument("--dezimalen", type=int, default=1, help="Nachkommastellen der T-Werte und Intervallgrenzen")
    p.add_argument("--verschiebung", default="auto", help="Rohwertverschiebung oder auto")
    ziel = p.add_mutually_exclusive_group()
    ziel.add_argument("--einfuegen", action="store_true", help="in die Instrumentdatei eintragen")
    ziel.add_argument("--ausgabe", help="Normgrundlage in diese Datei schreiben")
    args = p.parse_args(argv)
    try:
        instrument, quelle = baue_quelle(args)
    except Fehler as e:
        print(f"Fehler: {e}", file=sys.stderr)
        return 1
    text = json.dumps(quelle, indent=1, ensure_ascii=False) + "\n"
    if args.einfuegen:
        instrument["quellen"] = [q for q in instrument["quellen"] if q.get("id") != quelle["id"]] + [quelle]
        instrument.setdefault("formatversion", 2)
        Path(args.instrument).write_text(json.dumps(instrument, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
        print(f"{args.instrument}: Normgrundlage {quelle['id']!r} eingetragen ({len(quelle['zeilen'])} Rohwerte, "
              f"{len(quelle['gruppen'])} Bezugsgruppen, Intervall: {quelle.get('intervall', {}).get('typ', 'keines')}).")
    elif args.ausgabe:
        Path(args.ausgabe).write_text(text, encoding="utf-8")
    else:
        sys.stdout.write(text)
    return 0


if __name__ == "__main__":
    sys.exit(main())
