"""Minimaler Leser für R-Dateien im RDS-Format (XDR, Serialisierung Version 2 und 3).

Nur Python-Standardbibliothek. Unterstützt, was die Datenrahmen der
PID-5-Normpipeline enthalten: logische, ganzzahlige, reelle und Zeichenvektoren,
Listen, Attribute, Faktoren sowie die üblichen ALTREP-Klassen (kompakte
Sequenzen, Wrapper, verzögerte Zeichenketten).

Verwendung:
    from rds_lesen import lies_datenrahmen
    spalten = lies_datenrahmen("norms_full_age.rds")   # dict: Spaltenname -> Liste
"""
import bz2
import gzip
import lzma
import struct

_NA_INT = -2147483648


class RVektor:
    def __init__(self, typ, werte, attribute=None):
        self.typ = typ
        self.werte = werte
        self.attribute = attribute or {}


class RListe:
    def __init__(self, elemente, attribute=None):
        self.elemente = elemente
        self.attribute = attribute or {}


class _Leser:
    def __init__(self, daten):
        self.b = daten
        self.i = 0
        self.refs = []

    def int(self):
        v = struct.unpack_from(">i", self.b, self.i)[0]
        self.i += 4
        return v

    def roh(self, n):
        v = self.b[self.i:self.i + n]
        self.i += n
        return v

    def kopf(self):
        if self.roh(2) != b"X\n":
            raise ValueError("Nur das binäre XDR-Format wird unterstützt (saveRDS-Standard).")
        version = self.int()
        self.int()  # R-Version beim Schreiben
        self.int()  # minimale Leseversion
        if version == 3:
            self.roh(self.int())  # native Kodierung
        elif version != 2:
            raise ValueError("Serialisierungsversion %d wird nicht unterstützt." % version)

    @staticmethod
    def _attribute(paarliste):
        return {name: wert for name, wert in (paarliste or [])}

    def element(self):
        flags = self.int()
        typ = flags & 0xFF
        hat_attr = bool(flags & (1 << 9))
        hat_tag = bool(flags & (1 << 10))

        if typ in (254, 253, 242, 241, 247, 251, 252):  # NULL, Umgebungen, Marker
            return None
        if typ == 255:  # Referenz
            idx = flags >> 8 or self.int()
            return self.refs[idx - 1]
        if typ == 1:  # Symbol
            sym = ("SYM", self.element())
            self.refs.append(sym)
            return sym
        if typ == 9:  # Zeichenkette (CHARSXP)
            n = self.int()
            return None if n == -1 else self.roh(n).decode("utf-8")
        if typ == 2:  # Paarliste -> Liste von (Name, Wert)
            aus = []
            while True:
                if hat_attr:
                    self.element()
                tag = self.element() if hat_tag else None
                wert = self.element()
                name = tag[1] if isinstance(tag, tuple) else None
                aus.append((name, wert))
                naechstes = self.int()
                if naechstes & 0xFF == 254:
                    break
                if naechstes & 0xFF != 2:
                    self.i -= 4
                    aus.append((None, self.element()))
                    break
                hat_attr = bool(naechstes & (1 << 9))
                hat_tag = bool(naechstes & (1 << 10))
            return aus
        if typ in (10, 13):  # logisch, ganzzahlig
            n = self.int()
            werte = list(struct.unpack_from(">%di" % n, self.b, self.i))
            self.i += 4 * n
            werte = [None if v == _NA_INT else v for v in werte]
            if typ == 10:
                werte = [None if v is None else bool(v) for v in werte]
            attr = self._attribute(self.element()) if hat_attr else {}
            return RVektor("logical" if typ == 10 else "integer", werte, attr)
        if typ == 14:  # reell
            n = self.int()
            werte = list(struct.unpack_from(">%dd" % n, self.b, self.i))
            self.i += 8 * n
            attr = self._attribute(self.element()) if hat_attr else {}
            return RVektor("double", werte, attr)
        if typ == 16:  # Zeichenvektor
            n = self.int()
            werte = [self.element() for _ in range(n)]
            attr = self._attribute(self.element()) if hat_attr else {}
            return RVektor("character", werte, attr)
        if typ == 19:  # Liste
            n = self.int()
            elemente = [self.element() for _ in range(n)]
            attr = self._attribute(self.element()) if hat_attr else {}
            return RListe(elemente, attr)
        if typ == 238:  # ALTREP
            info = self.element()
            zustand = self.element()
            attr = self.element()
            klasse = info[0][1][1] if isinstance(info, list) and isinstance(info[0][1], tuple) else None
            vek = self._altrep(klasse, zustand)
            if isinstance(attr, list):
                vek.attribute = self._attribute(attr)
            return vek
        raise ValueError("Nicht unterstützter R-Objekttyp %d (Byte %d)." % (typ, self.i))

    @staticmethod
    def _altrep(klasse, zustand):
        if klasse == "compact_intseq":
            n, start, schritt = zustand.werte
            return RVektor("integer", [int(start + k * schritt) for k in range(int(n))])
        if klasse == "compact_realseq":
            n, start, schritt = zustand.werte
            return RVektor("double", [start + k * schritt for k in range(int(n))])
        if klasse in ("wrap_integer", "wrap_real", "wrap_string", "wrap_logical"):
            x = zustand.elemente[0]
            return RVektor(x.typ, x.werte)
        if klasse == "deferred_string":
            arg = zustand[0][1] if isinstance(zustand, list) else zustand
            return RVektor("character", [None if v is None else
                                         (str(int(v)) if float(v).is_integer() else repr(v)) for v in arg.werte])
        raise ValueError("Nicht unterstützte ALTREP-Klasse %r." % klasse)


def lies_rds(pfad):
    daten = open(pfad, "rb").read()
    for entpacken in (lzma.decompress, gzip.decompress, bz2.decompress):
        try:
            daten = entpacken(daten)
            break
        except Exception:
            continue
    leser = _Leser(daten)
    leser.kopf()
    return leser.element()


def lies_datenrahmen(pfad):
    """RDS-Datei mit einem data.frame -> dict Spaltenname -> Liste von Werten."""
    obj = lies_rds(pfad)
    if not isinstance(obj, RListe) or "names" not in obj.attribute:
        raise ValueError("%s enthält keinen Datenrahmen." % pfad)
    spalten = {}
    for name, spalte in zip(obj.attribute["names"].werte, obj.elemente):
        werte = spalte.werte
        stufen = spalte.attribute.get("levels")
        if stufen is not None and spalte.typ == "integer":
            werte = [None if v is None else stufen.werte[v - 1] for v in werte]
        spalten[name] = werte
    return spalten
