"""Minimal reader for R files in RDS format (XDR, serialization versions 2 and 3).

Python standard library only. Supports what the data frames of the PID-5 norm
pipeline contain: logical, integer, double, and character vectors, lists,
attributes, factors, and the usual ALTREP classes (compact sequences, wrappers,
deferred strings).

Usage:
    from read_rds import read_data_frame
    columns = read_data_frame("norms_full_age.rds")   # dict: column name -> list
"""
import bz2
import gzip
import lzma
import struct

_NA_INT = -2147483648


class RVector:
    def __init__(self, type, values, attributes=None):
        self.type = type
        self.values = values
        self.attributes = attributes or {}


class RList:
    def __init__(self, elements, attributes=None):
        self.elements = elements
        self.attributes = attributes or {}


class _Reader:
    def __init__(self, data):
        self.b = data
        self.i = 0
        self.refs = []

    def int(self):
        v = struct.unpack_from(">i", self.b, self.i)[0]
        self.i += 4
        return v

    def raw(self, n):
        v = self.b[self.i:self.i + n]
        self.i += n
        return v

    def header(self):
        if self.raw(2) != b"X\n":
            raise ValueError("Only the binary XDR format is supported (the saveRDS default).")
        version = self.int()
        self.int()  # R version that wrote the file
        self.int()  # minimal R version to read it
        if version == 3:
            self.raw(self.int())  # native encoding
        elif version != 2:
            raise ValueError("Serialization version %d is not supported." % version)

    @staticmethod
    def _attributes(pairlist):
        return {name: value for name, value in (pairlist or [])}

    def element(self):
        flags = self.int()
        type = flags & 0xFF
        has_attr = bool(flags & (1 << 9))
        has_tag = bool(flags & (1 << 10))

        if type in (254, 253, 242, 241, 247, 251, 252):  # NULL, environments, markers
            return None
        if type == 255:  # reference
            idx = flags >> 8 or self.int()
            return self.refs[idx - 1]
        if type == 1:  # symbol
            sym = ("SYM", self.element())
            self.refs.append(sym)
            return sym
        if type == 9:  # string (CHARSXP)
            n = self.int()
            return None if n == -1 else self.raw(n).decode("utf-8")
        if type == 2:  # pairlist -> list of (name, value)
            out = []
            while True:
                if has_attr:
                    self.element()
                tag = self.element() if has_tag else None
                value = self.element()
                name = tag[1] if isinstance(tag, tuple) else None
                out.append((name, value))
                following = self.int()
                if following & 0xFF == 254:
                    break
                if following & 0xFF != 2:
                    self.i -= 4
                    out.append((None, self.element()))
                    break
                has_attr = bool(following & (1 << 9))
                has_tag = bool(following & (1 << 10))
            return out
        if type in (10, 13):  # logical, integer
            n = self.int()
            values = list(struct.unpack_from(">%di" % n, self.b, self.i))
            self.i += 4 * n
            values = [None if v == _NA_INT else v for v in values]
            if type == 10:
                values = [None if v is None else bool(v) for v in values]
            attr = self._attributes(self.element()) if has_attr else {}
            return RVector("logical" if type == 10 else "integer", values, attr)
        if type == 14:  # double
            n = self.int()
            values = list(struct.unpack_from(">%dd" % n, self.b, self.i))
            self.i += 8 * n
            attr = self._attributes(self.element()) if has_attr else {}
            return RVector("double", values, attr)
        if type == 16:  # character vector
            n = self.int()
            values = [self.element() for _ in range(n)]
            attr = self._attributes(self.element()) if has_attr else {}
            return RVector("character", values, attr)
        if type == 19:  # list
            n = self.int()
            elements = [self.element() for _ in range(n)]
            attr = self._attributes(self.element()) if has_attr else {}
            return RList(elements, attr)
        if type == 238:  # ALTREP
            info = self.element()
            state = self.element()
            attr = self.element()
            cls = info[0][1][1] if isinstance(info, list) and isinstance(info[0][1], tuple) else None
            vec = self._altrep(cls, state)
            if isinstance(attr, list):
                vec.attributes = self._attributes(attr)
            return vec
        raise ValueError("Unsupported R object type %d (byte %d)." % (type, self.i))

    @staticmethod
    def _altrep(cls, state):
        if cls == "compact_intseq":
            n, start, step = state.values
            return RVector("integer", [int(start + k * step) for k in range(int(n))])
        if cls == "compact_realseq":
            n, start, step = state.values
            return RVector("double", [start + k * step for k in range(int(n))])
        if cls in ("wrap_integer", "wrap_real", "wrap_string", "wrap_logical"):
            x = state.elements[0]
            return RVector(x.type, x.values)
        if cls == "deferred_string":
            arg = state[0][1] if isinstance(state, list) else state
            return RVector("character", [None if v is None else
                                         (str(int(v)) if float(v).is_integer() else repr(v)) for v in arg.values])
        raise ValueError("Unsupported ALTREP class %r." % cls)


def read_rds(path):
    data = open(path, "rb").read()
    for decompress in (lzma.decompress, gzip.decompress, bz2.decompress):
        try:
            data = decompress(data)
            break
        except Exception:
            continue
    reader = _Reader(data)
    reader.header()
    return reader.element()


def read_data_frame(path):
    """RDS file with a data.frame -> dict column name -> list of values."""
    obj = read_rds(path)
    if not isinstance(obj, RList) or "names" not in obj.attributes:
        raise ValueError("%s does not contain a data frame." % path)
    columns = {}
    for name, column in zip(obj.attributes["names"].values, obj.elements):
        values = column.values
        levels = column.attributes.get("levels")
        if levels is not None and column.type == "integer":
            values = [None if v is None else levels.values[v - 1] for v in values]
        columns[name] = values
    return columns
