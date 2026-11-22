#!/usr/bin/env python3
"""
Small reader for the parts of a Liberty (.lib) file and a CDL netlist that the
course bakes into lesson data. It is not a general Liberty parser: it reads one
cell block at a time, which is all the bake scripts need.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from pathlib import Path


@dataclass
class Group:
    kind: str
    args: list[str]
    attrs: dict[str, str] = field(default_factory=dict)
    complex_attrs: list[tuple[str, list[str]]] = field(default_factory=list)
    groups: list["Group"] = field(default_factory=list)

    def find(self, kind: str) -> list["Group"]:
        return [g for g in self.groups if g.kind == kind]

    def first(self, kind: str) -> "Group | None":
        found = self.find(kind)
        return found[0] if found else None

    def num(self, name: str) -> float | None:
        raw = self.attrs.get(name)
        if raw is None:
            return None
        try:
            return float(raw)
        except ValueError:
            return None

    def complex_values(self, name: str) -> list[float]:
        for key, args in self.complex_attrs:
            if key == name:
                out: list[float] = []
                for arg in args:
                    out.extend(float(tok) for tok in arg.replace(",", " ").split())
                return out
        return []


def cell_block(text: str, cell: str) -> str:
    """Return the raw text of one `cell ("name") { ... }` block."""
    start = text.index(f'cell ("{cell}")')
    depth = 0
    for idx in range(text.index("{", start), len(text)):
        ch = text[idx]
        if ch == "{":
            depth += 1
        elif ch == "}":
            depth -= 1
            if depth == 0:
                return text[start : idx + 1]
    raise ValueError(f"Unterminated cell block for {cell}")


def library_header(text: str) -> str:
    """Text of the library group before the first cell."""
    return text[: text.index("cell (")]


_TOKEN = re.compile(r'"[^"]*"|[{}();:,]|[^\s{}();:,"]+')


def _split_args(raw: str) -> list[str]:
    return [m.strip('"').strip() for m in re.findall(r'"[^"]*"|[^,\s][^,]*', raw)]


def parse_group(text: str) -> Group:
    """Parse a single Liberty group (for example one cell block)."""
    text = re.sub(r"/\*.*?\*/", "", text, flags=re.S).replace("\\\n", " ")
    pos = 0

    def parse_body(group: Group) -> None:
        nonlocal pos
        while pos < len(text):
            m = re.compile(r"\s*").match(text, pos)
            pos = m.end() if m else pos
            if pos >= len(text):
                return
            if text[pos] == "}":
                pos += 1
                return
            name_m = re.compile(r"[A-Za-z_][\w.]*").match(text, pos)
            if not name_m:
                pos += 1
                continue
            name = name_m.group(0)
            pos = name_m.end()
            ws = re.compile(r"\s*").match(text, pos)
            pos = ws.end() if ws else pos
            if text[pos] == ":":
                end = text.index(";", pos)
                group.attrs[name] = text[pos + 1 : end].strip().strip('"')
                pos = end + 1
            elif text[pos] == "(":
                close = text.index(")", pos)
                args = _split_args(text[pos + 1 : close])
                pos = close + 1
                ws = re.compile(r"\s*").match(text, pos)
                pos = ws.end() if ws else pos
                if pos < len(text) and text[pos] == "{":
                    pos += 1
                    child = Group(name, args)
                    parse_body(child)
                    group.groups.append(child)
                else:
                    if pos < len(text) and text[pos] == ";":
                        pos += 1
                    group.complex_attrs.append((name, args))

    head = re.compile(r"\s*([A-Za-z_]\w*)\s*\(([^)]*)\)\s*\{").match(text)
    if not head:
        raise ValueError("Text does not start with a Liberty group")
    root = Group(head.group(1), _split_args(head.group(2)))
    pos = head.end()
    parse_body(root)
    return root


@dataclass
class Table:
    index1: list[float]
    index2: list[float]
    values: list[list[float]]


def read_table(group: Group | None) -> Table | None:
    if group is None:
        return None
    i1 = group.complex_values("index_1")
    i2 = group.complex_values("index_2")
    rows: list[list[float]] = []
    for key, args in group.complex_attrs:
        if key == "values":
            rows = [[float(tok) for tok in arg.replace(",", " ").split()] for arg in args]
    if not rows:
        return None
    return Table(i1, i2, rows)


def interpolate(table: Table, x1: float, x2: float | None = None) -> float:
    """Bilinear lookup, the same way a timing tool reads a Liberty table."""

    def bracket(axis: list[float], x: float) -> tuple[int, float]:
        if len(axis) < 2:
            return 0, 0.0
        i = 0
        while i < len(axis) - 2 and x > axis[i + 1]:
            i += 1
        return i, (x - axis[i]) / (axis[i + 1] - axis[i])

    i, ti = bracket(table.index1, x1)
    if not table.index2 or x2 is None:
        row = table.values[0] if len(table.values) == 1 else [r[0] for r in table.values]
        if len(row) < 2:
            return row[0]
        return row[i] + (row[i + 1] - row[i]) * ti
    j, tj = bracket(table.index2, x2)
    v = table.values
    top = v[i][j] + (v[i][j + 1] - v[i][j]) * tj
    bot = v[i + 1][j] + (v[i + 1][j + 1] - v[i + 1][j]) * tj
    return top + (bot - top) * ti


# --------------------------------------------------------------------------- #
# CDL (transistor-level netlist of each standard cell)
# --------------------------------------------------------------------------- #


@dataclass
class Device:
    name: str
    drain: str
    gate: str
    source: str
    body: str
    model: str
    width_um: float
    length_um: float
    fingers: int


@dataclass
class CellNetlist:
    name: str
    ports: list[str]
    devices: list[Device]
    raw: str


def read_cdl_cell(cdl_path: Path, cell: str) -> CellNetlist:
    text = cdl_path.read_text(encoding="utf-8")
    m = re.search(rf"^\.SUBCKT {re.escape(cell)} .*?^\.ENDS", text, flags=re.S | re.M)
    if not m:
        raise ValueError(f"{cell} not found in {cdl_path}")
    raw = m.group(0)
    joined = re.sub(r"\n\+\s*", " ", raw)
    ports: list[str] = []
    devices: list[Device] = []
    for line in joined.splitlines():
        parts = line.split()
        if not parts:
            continue
        if parts[0].upper() == ".SUBCKT":
            ports = parts[2:]
        elif parts[0][0].upper() == "M":
            params = dict(p.split("=", 1) for p in parts[6:] if "=" in p)
            devices.append(
                Device(
                    name=parts[0],
                    drain=parts[1],
                    gate=parts[2],
                    source=parts[3],
                    body=parts[4],
                    model=parts[5],
                    width_um=float(params["w"]),
                    length_um=float(params["l"]),
                    fingers=int(float(params.get("m", "1"))),
                )
            )
    return CellNetlist(cell, ports, devices, raw)
