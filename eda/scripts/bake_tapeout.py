#!/usr/bin/env python3
"""
Bake the data behind the Tapeout & Fabrication topic into public/data/tapeout/design.json.

What it produces, and where each part comes from:
  stream   What the layout stream of gcd holds: cells defined, references, wires and, for each
           layer, how many shapes came out of the cell library and how many the router drew.
           Read from the flow's own 6_final.gds with gdstk. The same totals for the processor core.
  window   Every shape in one small window of gcd, layer by layer and tagged by where it came
           from, with the outlines of the cells placed there. Clipped from the same file.
  fill     What the flow's metal fill step adds, from a second build of gcd with USE_FILL=1.
  blocks   The die sizes of the two course designs, from their layout files.
  files    Verbatim, line-numbered excerpts of the flow's merge script, the placement file, the
           merge log, and the layout stream written out as text, one record on a line.

Inputs:
  eda/work/{gcd,riscv32i}/{results,logs}   outputs of eda/scripts/run_orfs.sh
  eda/work/tapeout/gcd_fill                the build with fill, run by this script if missing
  eda/work/tapeout/{sky130hd.lyp,def2stream.py}
      the layer names and the merge script of the flow, copied out of the flow image

Tools: gdstk in the project's virtual environment, and the flow image through Docker.

Run from eda/scripts:
  PYTHONPATH=$PWD ../../.venv/bin/python bake_tapeout.py
"""

from __future__ import annotations

import json
import re
import struct
from collections import Counter
from pathlib import Path

import gdstk

from bake_processes import is_filler
from bake_rtl import EDA, ORFS_IMAGE, PUBLIC_DATA, WORK, docker, excerpt, find

FLOW = "/OpenROAD-flow-scripts/flow"
TAPEOUT = WORK / "tapeout"
OUT_PATH = PUBLIC_DATA / "tapeout" / "design.json"
PREFIX = "sky130_fd_sc_hd__"

DESIGNS = [
    {"id": "gcd", "name": "gcd", "top": "gcd", "results": WORK / "gcd" / "results"},
    {"id": "core", "name": "riscv32i", "top": "riscv", "results": WORK / "riscv32i" / "results"},
]

# The window of gcd drawn on the first page, in micrometers: three rows of cells, starting at a cell edge.
WINDOW = (3.68, 24.48, 17.48, 32.64)

# The layers that are drawn in the window, bottom to top, by the name the layer table gives them.
DRAWN = ["nwell", "diff", "tap", "poly", "licon1", "li1", "mcon", "met1", "via", "met2", "via2", "met3", "via3", "met4", "via4", "met5"]


def ensure_inputs() -> None:
    TAPEOUT.mkdir(parents=True, exist_ok=True)
    TAPEOUT.chmod(0o777)
    if not (TAPEOUT / "sky130hd.lyp").exists() or not (TAPEOUT / "def2stream.py").exists():
        docker(
            ORFS_IMAGE,
            [(TAPEOUT, "/o", "rw")],
            f"cp {FLOW}/platforms/sky130hd/sky130hd.lyp {FLOW}/util/def2stream.py /o/ && chmod a+rw /o/*",
        )
    out = TAPEOUT / "gcd_fill"
    if not (out / "results" / "6_final.gds").exists():
        print("  running the flow with metal fill: gcd")
        out.mkdir(parents=True, exist_ok=True)
        out.chmod(0o777)
        docker(
            ORFS_IMAGE,
            [(out, "/o", "rw")],
            f"cd {FLOW}; make DESIGN_CONFIG=designs/sky130hd/gcd/config.mk USE_FILL=1 finish > /o/flow.log 2>&1"
            " || (tail -30 /o/flow.log; exit 1);"
            " cp -r results/sky130hd/gcd/base /o/results; cp -r logs/sky130hd/gcd/base /o/logs; chmod -R a+rwX /o",
        )


def layer_names() -> dict[tuple[int, int], str]:
    """The names the flow's layer table gives to each pair of layer number and datatype."""
    text = (TAPEOUT / "sky130hd.lyp").read_text()
    return {(int(a), int(b)): name for name, a, b in re.findall(r"<name>(\S+) - (\d+)/(\d+)</name>", text)}


# --------------------------------------------------------------------------- #
# The layout stream of a design
# --------------------------------------------------------------------------- #


def is_library(name: str) -> bool:
    return name.startswith(PREFIX)


def count_shapes(top: gdstk.Cell) -> tuple[Counter, Counter]:
    """Shapes on each (layer, datatype): those inside library cells, and those the router wrote."""
    library: Counter = Counter()
    router: Counter = Counter()
    inside: dict[str, Counter] = {}
    for ref in top.references:
        cell = ref.cell
        if cell.name not in inside:
            inside[cell.name] = Counter((p.layer, p.datatype) for p in cell.get_polygons())
        (library if is_library(cell.name) else router).update(inside[cell.name])
    router.update((p.layer, p.datatype) for p in top.polygons)
    for path in top.paths:
        router.update(zip(path.layers, path.datatypes))
    return library, router


def stream_data(design: dict, names: dict[tuple[int, int], str]) -> dict:
    path = design["results"] / "6_final.gds"
    lib = gdstk.read_gds(str(path))
    top = next(c for c in lib.cells if c.name == design["top"])
    library, router = count_shapes(top)
    kinds = Counter(ref.cell.name for ref in top.references)
    placed = {k: n for k, n in kinds.items() if is_library(k)}
    short = lambda k: k.replace(PREFIX, "")
    logic = sum(n for k, n in placed.items() if not is_filler(short(k)))
    layers = []
    for key in sorted(set(library) | set(router)):
        name = names.get(key, f"{key[0]}/{key[1]}")
        base, _, purpose = name.partition(".")
        layers.append(
            {
                "name": base,
                "purpose": purpose or "drawing",
                "gds": f"{key[0]}/{key[1]}",
                "library": library[key],
                "router": router[key],
            }
        )
    most = max((k for k in placed if not is_filler(short(k)) and not short(k).startswith("tap")), key=lambda k: placed[k])
    die = top.bounding_box()
    return {
        "id": design["id"],
        "name": design["name"],
        "dieUm": round(die[1][0] - die[0][0], 3),
        "fileBytes": path.stat().st_size,
        "cellsDefined": len(lib.cells),
        "libraryCells": len(placed),
        "viaCells": sum(1 for k in kinds if not is_library(k)),
        "placed": sum(placed.values()),
        "logicCells": logic,
        "fillerCells": sum(placed.values()) - logic,
        "viaReferences": sum(n for k, n in kinds.items() if not is_library(k)),
        "wires": len(top.paths),
        "shapes": sum(library.values()) + sum(router.values()),
        "libraryShapes": sum(library.values()),
        "routerShapes": sum(router.values()),
        "labels": len(top.labels),
        "mostPlaced": {"cell": short(most), "count": placed[most], "shapes": len(lib[most].get_polygons())},
        "layers": layers,
    }


def library_file() -> dict:
    path = WORK / "pdk" / "sky130_fd_sc_hd.gds"
    lib = gdstk.read_gds(str(path))
    return {"fileBytes": path.stat().st_size, "cells": len(lib.cells)}


# --------------------------------------------------------------------------- #
# One window of gcd, shape by shape
# --------------------------------------------------------------------------- #


def narrowest(shapes: list[list[int]], size: list[int]) -> int | None:
    """The least width, in nanometers, of what a layer draws in the window once touching shapes are joined.

    Width is measured between two facing edges with drawn area between them. Shapes cut by the edge of the
    window are left out, because the cut makes them narrower than anything that was drawn.
    """
    polygons = [gdstk.Polygon([(s[i], s[i + 1]) for i in range(0, len(s), 2)]) for s in shapes]
    least = None
    for joined in gdstk.boolean(polygons, [], "or", precision=0.5):
        (ax, ay), (bx, by) = joined.bounding_box()
        if ax <= 0 or ay <= 0 or bx >= size[0] or by >= size[1]:
            continue
        points = [(round(x), round(y)) for x, y in joined.points]
        edges = list(zip(points, points[1:] + points[:1]))
        for axis in (0, 1):
            other = 1 - axis
            facing = [(a[axis], min(a[other], b[other]), max(a[other], b[other])) for a, b in edges if a[axis] == b[axis] and a[other] != b[other]]
            for i, (c1, low1, high1) in enumerate(facing):
                for c2, low2, high2 in facing[i + 1 :]:
                    low, high, gap = max(low1, low2), min(high1, high2), abs(c1 - c2)
                    if high <= low or gap == 0 or (least is not None and gap >= least):
                        continue
                    middle = [0.0, 0.0]
                    middle[axis], middle[other] = (c1 + c2) / 2, (low + high) / 2
                    if joined.contain(tuple(middle)):
                        least = gap
    return least


def window_data(names: dict[tuple[int, int], str]) -> dict:
    x0, y0, x1, y1 = WINDOW
    lib = gdstk.read_gds(str(DESIGNS[0]["results"] / "6_final.gds"))
    top = next(c for c in lib.cells if c.name == "gcd")
    frame = gdstk.rectangle((x0, y0), (x1, y1))
    drawn = {key: name.split(".")[0] for key, name in names.items() if name.endswith(".drawing") and name.split(".")[0] in DRAWN}
    # Each library cell carries one marker shape that covers the area it takes up in a row.
    marker = next(key for key, name in names.items() if name == "areaid.standardc")
    nm = lambda v, origin: int(round((v - origin) * 1000))

    def overlaps(box) -> bool:
        return box is not None and box[0][0] < x1 and box[1][0] > x0 and box[0][1] < y1 and box[1][1] > y0

    shapes: dict[str, dict[str, list[list[int]]]] = {name: {"library": [], "router": []} for name in DRAWN}
    whole = Counter()

    def add(polygon: gdstk.Polygon, origin: str) -> None:
        name = drawn.get((polygon.layer, polygon.datatype))
        if name is None or not overlaps(polygon.bounding_box()):
            return
        whole[origin] += 1
        for piece in gdstk.boolean(polygon, frame, "and", precision=1e-4):
            flat: list[int] = []
            for px, py in piece.points:
                flat += [nm(px, x0), nm(py, y0)]
            shapes[name][origin].append(flat)

    cells = []
    for ref in top.references:
        if not overlaps(ref.bounding_box()):
            continue
        origin = "library" if is_library(ref.cell.name) else "router"
        for polygon in ref.get_polygons():
            add(polygon, origin)
        if origin == "library":
            outline = [p.bounding_box() for p in ref.get_polygons(layer=marker[0], datatype=marker[1])]
            ax, ay = min(b[0][0] for b in outline), min(b[0][1] for b in outline)
            bx, by = max(b[1][0] for b in outline), max(b[1][1] for b in outline)
            if ax < x1 - 1e-6 and bx > x0 + 1e-6 and ay < y1 - 1e-6 and by > y0 + 1e-6:
                kind = ref.cell.name.replace(PREFIX, "")
                cells.append(
                    {
                        "kind": kind,
                        "filler": is_filler(kind),
                        "box": [nm(max(ax, x0), x0), nm(max(ay, y0), y0), nm(min(bx, x1), x0), nm(min(by, y1), y0)],
                        "cut": bx > x1 + 1e-6 or ax < x0 - 1e-6 or by > y1 + 1e-6 or ay < y0 - 1e-6,
                    }
                )
    for polygon in top.polygons:
        add(polygon, "router")
    for path in top.paths:
        for polygon in path.to_polygons():
            add(polygon, "router")
    cells.sort(key=lambda c: (c["box"][1], c["box"][0]))
    size = [nm(x1, x0), nm(y1, y0)]
    return {
        "originUm": [x0, y0],
        "sizeNm": size,
        "cells": cells,
        "layers": [
            {"name": name, "narrowestNm": narrowest(shapes[name]["library"] + shapes[name]["router"], size), **shapes[name]}
            for name in DRAWN
            if shapes[name]["library"] or shapes[name]["router"]
        ],
        "shapes": dict(whole),
    }


# --------------------------------------------------------------------------- #
# Metal fill
# --------------------------------------------------------------------------- #


def fill_data(plain_shapes: int) -> dict:
    log = (TAPEOUT / "gcd_fill" / "logs" / "6_1_fill.log").read_text()
    layers = []
    before = 0
    for name, total in re.findall(r"Filling layer (\w+)\.\n.*\n.*Total fills: (\d+)\.", log):
        # The log keeps a running total.
        layers.append({"name": name, "shapes": int(total) - before})
        before = int(total)
    path = TAPEOUT / "gcd_fill" / "results" / "6_final.gds"
    lib = gdstk.read_gds(str(path))
    top = next(c for c in lib.cells if c.name == "gcd")
    library, router = count_shapes(top)
    shapes = sum(library.values()) + sum(router.values())
    assert shapes - plain_shapes == before, f"the stream gained {shapes - plain_shapes} shapes and the log reports {before} fills"
    return {"total": before, "layers": layers, "fileBytes": path.stat().st_size, "shapes": shapes}


# --------------------------------------------------------------------------- #
# The layout stream as text
# --------------------------------------------------------------------------- #

RECORDS = {
    0x00: "HEADER", 0x01: "BGNLIB", 0x02: "LIBNAME", 0x03: "UNITS", 0x04: "ENDLIB", 0x05: "BGNSTR", 0x06: "STRNAME",
    0x07: "ENDSTR", 0x08: "BOUNDARY", 0x09: "PATH", 0x0A: "SREF", 0x0B: "AREF", 0x0C: "TEXT", 0x0D: "LAYER",
    0x0E: "DATATYPE", 0x0F: "WIDTH", 0x10: "XY", 0x11: "ENDEL", 0x12: "SNAME", 0x13: "COLROW", 0x16: "TEXTTYPE",
    0x17: "PRESENTATION", 0x19: "STRING", 0x1A: "STRANS", 0x1B: "MAG", 0x1C: "ANGLE", 0x21: "PATHTYPE",
    0x2B: "PROPATTR", 0x2C: "PROPVALUE", 0x2D: "BOX", 0x2E: "BOXTYPE", 0x30: "BGNEXTN", 0x31: "ENDEXTN",
}  # fmt: skip


def real8(raw: bytes) -> float:
    """The eight-byte number format of the stream: a sign, a power of 16 and a fraction."""
    sign = -1 if raw[0] & 0x80 else 1
    return sign * int.from_bytes(raw[1:], "big") / float(1 << 56) * 16.0 ** ((raw[0] & 0x7F) - 64)


def stream_as_text(path: Path) -> tuple[list[str], Counter]:
    """Every record of a GDSII file on a line of its own: the name of the record, then its values."""
    data = path.read_bytes()
    lines: list[str] = []
    kinds: Counter = Counter()
    at = 0
    while at < len(data):
        size, kind, form = struct.unpack(">HBB", data[at : at + 4])
        body = data[at + 4 : at + size]
        if form == 2:
            values = [str(v) for v in struct.unpack(f">{len(body) // 2}h", body)]
        elif form == 3:
            values = [str(v) for v in struct.unpack(f">{len(body) // 4}l", body)]
        elif form == 5:
            values = [f"{real8(body[i : i + 8]):.6g}" for i in range(0, len(body), 8)]
        elif form == 6:
            values = [body.rstrip(b"\0").decode("ascii")]
        elif form == 1:
            values = ["0x%04x" % struct.unpack(">H", body)[0]]
        else:
            values = []
        name = RECORDS[kind]
        kinds[name] += 1
        lines.append(" ".join([name] + values))
        at += size
    return lines, kinds


FLOP = PREFIX + "dfxtp_4"


def stream_picks(l: list[str]) -> list[tuple[str, int, int]]:
    cell = find(l, rf"^STRNAME {FLOP}$")
    rail = find(l, r"^PATH$", cell)
    label = find(l, r"^TEXT$", cell)
    top = find(l, r"^STRNAME gcd$")
    ref = find(l, rf"^SNAME {FLOP}$", top) - 1
    end = find(l, r"^ENDSTR$", ref)
    wire = max(i for i in range(ref, end) if l[i] == "PATH")
    assert rail < label < top and l[find(l, r"^ENDEL$", wire) + 1] == "ENDSTR"
    return [
        ("gd-head", 0, 3),
        ("gd-via", 4, find(l, r"^ENDEL$", 4)),
        ("gd-cell", cell - 1, cell),
        ("gd-rail", rail, find(l, r"^ENDEL$", rail)),
        ("gd-label", label, find(l, r"^ENDEL$", label)),
        ("gd-top", top - 1, top),
        ("gd-ref", ref, find(l, r"^ENDEL$", ref)),
        ("gd-wire", wire, find(l, r"^ENDEL$", wire)),
        ("gd-end", end, end + 1),
    ]


def def_picks(wire: tuple[str, str, str]):
    """`wire` is the net, the layer and the first point of the wire shown on the stream tab."""

    def picks(l: list[str]) -> list[tuple[str, int, int]]:
        units = find(l, r"^UNITS DISTANCE")
        comps = find(l, r"^COMPONENTS \d+")
        flop = find(l, rf"{FLOP} \+ PLACED", comps)
        nets = find(l, r"^NETS \d+")
        net = find(l, rf"^\s+- {re.escape(wire[0])} ", nets)
        segment = find(l, rf"{wire[1]} \( {wire[2]} \)", net)
        assert segment < find(l, r"^\s+- ", net + 1), "the wire is not part of that net"
        return [
            ("df-units", units, units + 1),
            ("df-comps", comps, comps),
            ("df-flop", flop, flop),
            ("df-nets", nets, nets),
            ("df-net", net, net),
            ("df-wire", segment, segment),
        ]

    return picks


def script_picks(l: list[str]) -> list[tuple[str, int, int]]:
    tech = find(l, r"# Load technology file")
    load = find(l, r"# Load def file")
    clear = find(l, r"# Clear cells")
    merge = find(l, r"# Load in the gds to merge")
    copy = find(l, r"# Copy the top level only")
    missing = find(l, r"missing_cell = False")
    check = find(l, r"for i in top_only_layout.each_cell", missing)
    found = find(l, r"if not missing_cell")
    orphan = find(l, r"orphan_cell = False")
    seal = find(l, r"if seal_file:")
    write = find(l, r"# Write out the GDS")
    return [
        ("ms-tech", tech, load - 2),
        ("ms-def", load, clear - 2),
        ("ms-clear", clear, merge - 2),
        ("ms-merge", merge, copy - 2),
        ("ms-copy", copy, missing - 2),
        ("ms-missing", check, check + 2),
        ("ms-missing-2", found, found + 1),
        ("ms-orphan", orphan, seal - 2),
        ("ms-seal", seal, write - 2),
        ("ms-write", write, write + 1),
    ]


def log_picks(l: list[str]) -> list[tuple[str, int, int]]:
    library = find(l, r"sky130_fd_sc_hd\.gds")
    matching = find(l, r"All LEF cells have matching")
    orphan = find(l, r"No orphan cells")
    return [("lg-read", 0, 0), ("lg-library", library, library), ("lg-matching", matching, matching), ("lg-orphan", orphan, orphan)]


def files_data() -> tuple[dict, Counter]:
    results = DESIGNS[0]["results"]
    lines, kinds = stream_as_text(results / "6_final.gds")
    text = TAPEOUT / "out" / "6_final.gds.txt"
    text.parent.mkdir(parents=True, exist_ok=True)
    text.write_text("\n".join(lines) + "\n")
    stream = excerpt(text, "results/sky130hd/gcd/base/6_final.gds", stream_picks)
    stream["name"] = "6_final.gds"
    # The last wire of the stream, found again in the placement file.
    wire = next(s for s in stream["segments"] if s["id"] == "gd-wire")["text"].splitlines()
    value = lambda record: next(line.split(" ", 1)[1] for line in wire if line.startswith(record + " "))
    layer = {"68": "met1", "69": "met2", "70": "met3", "71": "met4", "72": "met5"}[value("LAYER")]
    first = " ".join(value("XY").split()[:2])
    return (
        {
            "script": excerpt(TAPEOUT / "def2stream.py", "flow/util/def2stream.py", script_picks),
            "def": excerpt(results / "6_final.def", "results/sky130hd/gcd/base/6_final.def", def_picks((value("PROPVALUE"), layer, first))),
            "stream": stream,
            "log": excerpt(WORK / "gcd" / "logs" / "6_1_merge.log", "logs/sky130hd/gcd/base/6_1_merge.log", log_picks),
        },
        kinds,
    )


def main() -> None:
    ensure_inputs()
    names = layer_names()
    print("stream")
    streams = [stream_data(design, names) for design in DESIGNS]
    for s in streams:
        print(f"  {s['id']}: {s['fileBytes']} bytes, {s['cellsDefined']} cells defined ({s['libraryCells']} library, {s['viaCells']} via), {s['placed']} placed ({s['logicCells']} logic), {s['viaReferences']} vias, {s['wires']} wires, {s['shapes']} shapes ({s['libraryShapes']} library, {s['routerShapes']} router), most placed {s['mostPlaced']}")
    print(f"  layers of gcd: {[(l['name'], l['purpose'], l['library'], l['router']) for l in streams[0]['layers']]}")
    library = library_file()
    print(f"  library file: {library}")

    print("window")
    window = window_data(names)
    print(f"  {len(window['cells'])} cells, {window['shapes']} shapes, layers {[(l['name'], len(l['library']), len(l['router'])) for l in window['layers']]}")

    print("fill")
    fill = fill_data(streams[0]["shapes"])
    print(f"  {fill}")

    print("files")
    files, kinds = files_data()
    print(f"  {sum(kinds.values())} records: {kinds.most_common(8)}")

    data = {
        "source": {
            "tools": f"KLayout and OpenROAD in {ORFS_IMAGE}; gdstk for reading the layout streams",
            "scripts": ["eda/scripts/bake_tapeout.py"],
            "note": "Counts are of shapes as the stream stores them. A wire with three bends is one shape.",
        },
        "streams": streams,
        "libraryFile": library,
        "records": {"total": sum(kinds.values()), "kinds": dict(kinds.most_common())},
        "window": window,
        "fill": fill,
        "files": files,
    }
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps(data, separators=(",", ":")) + "\n")
    print(f"Wrote {OUT_PATH} ({OUT_PATH.stat().st_size / 1000:.0f} kB)")


if __name__ == "__main__":
    main()
