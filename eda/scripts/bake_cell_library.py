#!/usr/bin/env python3
"""
Bake the views of a handful of real SKY130 standard cells into
public/data/cells/library.json for the Logic Gates & Standard Cells topic.

For each cell it reads every file that describes it to a tool:
  Liberty (.lib)   timing tables, pin capacitance, leakage, logic function
  LEF              footprint, pin shapes, blockages
  GDS              the drawn mask layers
  CDL              the transistor netlist
and it cuts verbatim excerpts of those files for the annotated file viewer.

All inputs are open SKY130 files (Apache-2.0) shipped with the OpenROAD flow
sky130hd platform, already copied into the gitignored eda/work/pdk folder.

Invoked inside the OpenROAD flow image, which provides the klayout Python module:
  docker run --rm -v "$(pwd):/repo" openroad/orfs:26Q4-529-gf5504444e \
      python3 /repo/eda/scripts/bake_cell_library.py
"""

from __future__ import annotations

import json
import re
import sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from liberty_lite import Group, cell_block, library_header, parse_group, read_cdl_cell, read_table  # noqa: E402

REPO_ROOT = Path("/repo") if Path("/repo/eda").exists() else Path(__file__).resolve().parents[2]
PDK_DIR = REPO_ROOT / "eda" / "work" / "pdk"
LIB_PATH = PDK_DIR / "sky130_fd_sc_hd__tt_025C_1v80.lib"
LEF_PATH = PDK_DIR / "sky130_fd_sc_hd_merged.lef"
GDS_PATH = PDK_DIR / "sky130_fd_sc_hd.gds"
CDL_PATH = PDK_DIR / "sky130hd.cdl"
TLEF_CANDIDATES = [
    PDK_DIR / "sky130_fd_sc_hd.tlef",
    Path("/OpenROAD-flow-scripts/flow/platforms/sky130hd/lef/sky130_fd_sc_hd.tlef"),
]
OUT_PATH = REPO_ROOT / "public" / "data" / "cells" / "library.json"
DATA_DIR = REPO_ROOT / "public" / "data"

PREFIX = "sky130_fd_sc_hd__"
CELLS = [
    "inv_1", "inv_2", "inv_4", "inv_8",
    "nand2_1", "nand2_2", "nand2_4", "nand2_8",
    "nor2_1", "dfxtp_1",
]
LAYOUT_CELLS = ["inv_1", "nand2_1", "nand2_4", "nor2_1", "dfxtp_1"]
EXCERPT_CELL = "nand2_1"

# GDS layer / datatype pairs of the drawn layers inside a standard cell
GDS_LAYERS = {
    "nwell": (64, 20),
    "diff": (65, 20),
    "poly": (66, 20),
    "licon": (66, 44),
    "li1": (67, 20),
    "mcon": (67, 44),
    "met1": (68, 20),
}
GDS_LABELS = {"li1": (67, 5), "met1": (68, 5)}


def num(value: float, digits: int = 6) -> float:
    return float(f"{value:.{digits}g}")


# --------------------------------------------------------------------------- #
# Liberty
# --------------------------------------------------------------------------- #


def table_json(group: Group | None) -> list[list[float]] | None:
    table = read_table(group)
    return [[num(v, 5) for v in row] for row in table.values] if table else None


def liberty_cell_json(cell: Group) -> dict:
    pins = []
    arcs = []
    constraints = []
    for pin in cell.find("pin"):
        name = pin.args[0]
        pins.append(
            {
                "name": name,
                "direction": pin.attrs.get("direction", ""),
                "capacitancePf": pin.num("capacitance"),
                "isClock": pin.attrs.get("clock") == "true",
                "maxCapacitancePf": pin.num("max_capacitance"),
                "function": pin.attrs.get("function"),
            }
        )
        for timing in pin.find("timing"):
            kind = timing.attrs.get("timing_type", "combinational")
            if kind in ("setup_rising", "hold_rising"):
                ref = read_table(timing.first("rise_constraint"))
                constraints.append(
                    {
                        "type": kind,
                        "pin": name,
                        "relatedPin": timing.attrs.get("related_pin"),
                        "clockSlewNs": ref.index1 if ref else [],
                        "dataSlewNs": ref.index2 if ref else [],
                        "riseNs": table_json(timing.first("rise_constraint")),
                        "fallNs": table_json(timing.first("fall_constraint")),
                    }
                )
            elif timing.first("cell_rise") is not None:
                ref = read_table(timing.first("cell_rise"))
                arcs.append(
                    {
                        "from": timing.attrs.get("related_pin"),
                        "to": name,
                        "sense": timing.attrs.get("timing_sense"),
                        "type": kind,
                        "slewNs": [num(v, 5) for v in ref.index1] if ref else [],
                        "loadPf": [num(v, 5) for v in ref.index2] if ref else [],
                        "cellRiseNs": table_json(timing.first("cell_rise")),
                        "cellFallNs": table_json(timing.first("cell_fall")),
                        "riseTransitionNs": table_json(timing.first("rise_transition")),
                        "fallTransitionNs": table_json(timing.first("fall_transition")),
                    }
                )
    ff = cell.first("ff")
    return {
        "areaUm2": cell.num("area"),
        "footprint": cell.attrs.get("cell_footprint"),
        "leakageNw": cell.num("cell_leakage_power"),
        "leakageStates": [
            {"when": g.attrs.get("when", ""), "nW": num(float(g.attrs["value"]), 5)} for g in cell.find("leakage_power")
        ],
        "sequential": {"clockedOn": ff.attrs.get("clocked_on"), "nextState": ff.attrs.get("next_state")} if ff else None,
        "pins": pins,
        "arcs": arcs,
        "constraints": constraints,
    }


def header_value(header: str, key: str) -> str | None:
    m = re.search(rf"^\s*{re.escape(key)}\s*:\s*\"?([^\";]+)\"?\s*;", header, flags=re.M)
    return m.group(1).strip() if m else None


# --------------------------------------------------------------------------- #
# LEF
# --------------------------------------------------------------------------- #


def lef_macro_text(lef: str, cell: str) -> str:
    m = re.search(rf"^MACRO {re.escape(cell)}\n.*?^END {re.escape(cell)}", lef, flags=re.S | re.M)
    if not m:
        raise ValueError(f"{cell} not in LEF")
    return m.group(0)


def lef_macro_json(text: str) -> dict:
    size = re.search(r"SIZE\s+([\d.]+)\s+BY\s+([\d.]+)", text)
    pins = []
    for m in re.finditer(r"^  PIN (\S+)\n(.*?)^  END \1", text, flags=re.S | re.M):
        body = m.group(2)
        shapes = []
        layer = None
        for line in body.splitlines():
            lm = re.match(r"\s*LAYER (\S+)", line)
            if lm:
                layer = lm.group(1)
            rm = re.match(r"\s*RECT\s+(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)", line)
            if rm and layer:
                shapes.append({"layer": layer, "rect": [round(float(v), 3) for v in rm.groups()]})
        direction = re.search(r"DIRECTION (\S+)", body)
        use = re.search(r"USE (\S+)", body)
        pins.append(
            {
                "name": m.group(1),
                "direction": direction.group(1) if direction else "",
                "use": use.group(1) if use else "SIGNAL",
                "shapes": shapes,
            }
        )
    obs = []
    om = re.search(r"^  OBS\n(.*?)^  END", text, flags=re.S | re.M)
    if om:
        layer = None
        for line in om.group(1).splitlines():
            lm = re.match(r"\s*LAYER (\S+)", line)
            if lm:
                layer = lm.group(1)
            rm = re.match(r"\s*RECT\s+(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)", line)
            if rm and layer:
                obs.append({"layer": layer, "rect": [round(float(v), 3) for v in rm.groups()]})
    cls = re.search(r"CLASS (\S+)", text)
    site = re.search(r"SITE (\S+)", text)
    return {
        "class": cls.group(1) if cls else "",
        "site": site.group(1) if site else "",
        "widthUm": float(size.group(1)) if size else 0.0,
        "heightUm": float(size.group(2)) if size else 0.0,
        "pins": pins,
        "obstructions": obs,
    }


# --------------------------------------------------------------------------- #
# GDS
# --------------------------------------------------------------------------- #


def gds_layouts(cells: list[str]) -> dict[str, dict]:
    import klayout.db as kdb  # provided by the OpenROAD flow image

    layout = kdb.Layout()
    layout.read(str(GDS_PATH))
    dbu = layout.dbu
    out: dict[str, dict] = {}
    for short in cells:
        cell = layout.cell(PREFIX + short)
        layers: dict[str, list[list[float]]] = {}
        for name, (ln, dt) in GDS_LAYERS.items():
            idx = layout.find_layer(ln, dt)
            polys: list[list[float]] = []
            if idx is not None:
                region = kdb.Region(cell.begin_shapes_rec(idx))
                region.merge()
                for poly in region.each():
                    pts: list[float] = []
                    for p in poly.each_point_hull():
                        pts += [round(p.x * dbu, 3), round(p.y * dbu, 3)]
                    polys.append(pts)
            layers[name] = polys
        labels = []
        for name, (ln, dt) in GDS_LABELS.items():
            idx = layout.find_layer(ln, dt)
            if idx is None:
                continue
            seen = set()
            for shape in cell.shapes(idx).each():
                if shape.is_text():
                    t = shape.text
                    key = (t.string, name)
                    if key in seen:
                        continue
                    seen.add(key)
                    labels.append({"text": t.string, "layer": name, "x": round(t.x * dbu, 3), "y": round(t.y * dbu, 3)})
        box = cell.bbox()
        out[short] = {
            "bbox": [round(v * dbu, 3) for v in (box.left, box.bottom, box.right, box.top)],
            "layers": layers,
            "labels": labels,
        }
    return out


# --------------------------------------------------------------------------- #
# Verbatim excerpts for the annotated file viewer
# --------------------------------------------------------------------------- #


def group_end(lines: list[str], start: int) -> int:
    """Index of the line that closes the group opened on lines[start]."""
    depth = 0
    for i in range(start, len(lines)):
        depth += lines[i].count("{") - lines[i].count("}")
        if depth == 0 and "{" in "".join(lines[start : i + 1]):
            return i
    raise ValueError("Unterminated group")


def find(lines: list[str], pattern: str, start: int = 0, end: int | None = None) -> int:
    rx = re.compile(pattern)
    for i in range(start, end if end is not None else len(lines)):
        if rx.search(lines[i]):
            return i
    raise ValueError(f"Pattern not found: {pattern}")


def segments(lines: list[str], picks: list[tuple[str, int, int]], first_line: int = 1) -> list[dict]:
    """Turn picked [start, end] line ranges into excerpt segments, marking every gap as omitted."""
    out: list[dict] = []
    cursor = picks[0][1]
    for seg_id, a, b in picks:
        if a > cursor:
            out.append({"id": "omitted", "omittedLines": a - cursor})
        out.append({"id": seg_id, "startLine": first_line + a, "text": "\n".join(lines[a : b + 1])})
        cursor = b + 1
    return out


def liberty_excerpt(lib_text: str) -> list[dict]:
    header_lines = library_header(lib_text).rstrip().splitlines()
    picks: list[tuple[str, int, int]] = []
    picks.append(("lib-name", 0, 0))
    a = find(header_lines, r"delay_model")
    b = find(header_lines, r"capacitive_load_unit")
    picks.append(("lib-units", a, b))
    a = find(header_lines, r"operating_conditions")
    picks.append(("lib-corner", a, group_end(header_lines, a)))
    a = find(header_lines, r'lu_table_template \("del_1_7_7"\)')
    picks.append(("lib-template", a, group_end(header_lines, a)))
    a = find(header_lines, r"input_threshold_pct_fall")
    b = find(header_lines, r"slew_upper_threshold_pct_rise")
    picks.append(("lib-thresholds", a, b))
    out = segments(header_lines, picks)

    full_lines = lib_text.splitlines()
    cell_start = find(full_lines, rf'cell \("{PREFIX}{EXCERPT_CELL}"\)')
    cell_end = group_end(full_lines, cell_start)
    lines = full_lines[cell_start : cell_end + 1]
    out.append({"id": "omitted", "omittedLines": cell_start - len(header_lines), "note": "other cells"})

    picks = []
    last_leak = 0
    i = 0
    while True:
        try:
            i = find(lines, r"leakage_power \(\)", i + 1, 30)
        except ValueError:
            break
        last_leak = group_end(lines, i)
    picks.append(("cell-leakage", 0, last_leak))
    a = find(lines, r"^\s*area :")
    picks.append(("cell-area", a, find(lines, r"cell_leakage_power")))
    a = find(lines, r'pg_pin \("VGND"\)')
    picks.append(("cell-power-pins", a, group_end(lines, a)))
    a = find(lines, r'pg_pin \("VPWR"\)')
    picks.append(("cell-power-pins-2", a, group_end(lines, a)))

    pin_a = find(lines, r'pin \("A"\)')
    pin_a_end = group_end(lines, pin_a)
    ip = find(lines, r"internal_power", pin_a, pin_a_end)
    picks.append(("pin-input", pin_a, ip - 1))
    picks.append(("pin-input-2", group_end(lines, ip) + 1, pin_a_end))

    pin_y = find(lines, r'pin \("Y"\)')
    pin_y_end = group_end(lines, pin_y)
    picks.append(("pin-output", pin_y, find(lines, r"function", pin_y, pin_y_end)))
    timing = find(lines, r"timing \(\)", pin_y, pin_y_end)
    fall = find(lines, r"cell_fall", timing)
    picks.append(("arc-table", timing, group_end(lines, fall)))
    timing_end = group_end(lines, timing)
    rel = find(lines, r"related_pin", timing, timing_end)
    picks.append(("arc-meta", rel, rel))
    sense = find(lines, r"timing_sense", timing, timing_end)
    picks.append(("arc-meta-2", sense, timing_end))
    picks.append(("cell-close", pin_y_end, len(lines) - 1))
    out += segments(lines, picks, first_line=cell_start + 1)
    return out


def tech_lef_excerpt(tlef_text: str | None) -> list[dict]:
    if not tlef_text:
        return []
    tl = tlef_text.splitlines()
    a = find(tl, r"^SITE unithd$")
    b = find(tl, r"^END unithd$", a)
    m1 = find(tl, r"^LAYER met1$")
    return segments(tl, [("lef-site", a, b), ("lef-layer", m1, find(tl, r"WIDTH 0\.14", m1))])


def lef_excerpt(lef_text: str) -> list[dict]:
    full = lef_text.splitlines()
    start = find(full, rf"^MACRO {PREFIX}{EXCERPT_CELL}$")
    end = find(full, rf"^END {PREFIX}{EXCERPT_CELL}$", start)
    lines = full[start : end + 1]
    picks = [("lef-macro", 0, find(lines, r"SITE unithd"))]
    for seg_id, pin in (("lef-pin-in", "A"), ("lef-pin-out", "Y"), ("lef-pin-rails", "VGND"), ("lef-pin-rails-2", "VPWR")):
        a = find(lines, rf"^  PIN {pin}$")
        picks.append((seg_id, a, find(lines, rf"^  END {pin}$", a)))
    a = find(lines, r"^  OBS$")
    picks.append(("lef-obs", a, find(lines, r"^  END$", a)))
    picks.append(("lef-end", len(lines) - 1, len(lines) - 1))
    return segments(lines, picks, first_line=start + 1)


def cdl_excerpt(cdl_text: str) -> list[dict]:
    full = cdl_text.splitlines()
    start = find(full, rf"^\.SUBCKT {PREFIX}{EXCERPT_CELL} ")
    end = find(full, r"^\.ENDS", start)
    lines = full[start : end + 1]
    pmos = find(lines, r"^MMP0")
    nmos = find(lines, r"^MMN0")
    picks = [
        ("cdl-ports", 0, pmos - 1),
        ("cdl-pmos", pmos, nmos - 1),
        ("cdl-nmos", nmos, len(lines) - 2),
        ("cdl-end", len(lines) - 1, len(lines) - 1),
    ]
    return segments(lines, picks, first_line=start + 1)


def netlist_excerpt() -> dict | None:
    """One real instance of the excerpt cell from the routed gcd netlist."""
    path = REPO_ROOT / "eda" / "work" / "gcd" / "results" / "6_final.v"
    if not path.exists():
        return None
    lines = path.read_text(encoding="utf-8").splitlines()
    try:
        a = find(lines, rf"^\s*{PREFIX}{EXCERPT_CELL} ")
    except ValueError:
        return None
    b = find(lines, r"\);", a)
    return {"file": "gcd / 6_final.v", "startLine": a + 1, "text": "\n".join(ln.strip() for ln in lines[a : b + 1])}


# --------------------------------------------------------------------------- #
# Use in the course specimens
# --------------------------------------------------------------------------- #


def specimen_usage() -> list[dict]:
    out = []
    for path in sorted(DATA_DIR.glob("*/layout2d.json")):
        data = json.loads(path.read_text(encoding="utf-8"))
        masters = Counter(c["shortMaster"] for c in data.get("cells", []))
        logic = Counter({k: v for k, v in masters.items() if not re.match(r"(fill|decap|tap)", k)})
        out.append(
            {
                "specimenId": data.get("specimenId", path.parent.name),
                "instanceCount": sum(masters.values()),
                "logicInstanceCount": sum(logic.values()),
                "distinctCells": len(logic),
                "top": [{"cell": k, "count": v} for k, v in logic.most_common(12)],
                "counts": {c: masters.get(c, 0) for c in CELLS},
                "flopCount": sum(v for k, v in masters.items() if re.match(r"(df|sdf|edf)", k)),
            }
        )
    return out


def main() -> None:
    lib_text = LIB_PATH.read_text(encoding="utf-8")
    lef_text = LEF_PATH.read_text(encoding="utf-8")
    cdl_text = CDL_PATH.read_text(encoding="utf-8")
    tlef_path = next((p for p in TLEF_CANDIDATES if p.exists()), None)
    tlef_text = tlef_path.read_text(encoding="utf-8") if tlef_path else None
    header = library_header(lib_text)

    site = {"name": "unithd", "widthUm": 0.46, "heightUm": 2.72}
    if tlef_text:
        m = re.search(r"^SITE unithd\n.*?SIZE ([\d.]+) BY ([\d.]+)", tlef_text, flags=re.S | re.M)
        if m:
            site = {"name": "unithd", "widthUm": float(m.group(1)), "heightUm": float(m.group(2))}

    all_cells = re.findall(rf'cell \("{PREFIX}(\w+)"\)', lib_text)
    families: dict[str, list[int]] = {}
    for name in all_cells:
        m = re.match(r"(.+)_(\d+)$", name)
        if m:
            families.setdefault(m.group(1), []).append(int(m.group(2)))

    layouts = gds_layouts(LAYOUT_CELLS)
    cells = {}
    for short in CELLS:
        lib_cell = parse_group(cell_block(lib_text, PREFIX + short))
        lef = lef_macro_json(lef_macro_text(lef_text, PREFIX + short))
        netlist = read_cdl_cell(CDL_PATH, PREFIX + short)
        entry = {
            "name": PREFIX + short,
            "shortName": short,
            **liberty_cell_json(lib_cell),
            "lef": lef,
            "siteCount": round(lef["widthUm"] / site["widthUm"]),
            "devices": [
                {
                    "name": d.name,
                    "type": "pmos" if d.model.startswith("pfet") else "nmos",
                    "widthUm": d.width_um,
                    "lengthUm": d.length_um,
                    "fingers": d.fingers,
                }
                for d in netlist.devices
            ],
            "layout": layouts.get(short),
        }
        cells[short] = entry

    data = {
        "library": {
            "name": re.search(r'library \("([^"]+)"\)', header).group(1),
            "cellCount": len(all_cells),
            "familyCount": len(families),
            "families": {k: sorted(v) for k, v in families.items() if k in ("inv", "buf", "nand2", "nor2", "dfxtp", "clkbuf")},
            "corner": {
                "process": "tt",
                "voltageV": float(header_value(header, "nom_voltage") or 1.8),
                "temperatureC": float(header_value(header, "nom_temperature") or 25),
            },
            "units": {
                "time": header_value(header, "time_unit"),
                "voltage": header_value(header, "voltage_unit"),
                "leakagePower": header_value(header, "leakage_power_unit"),
                "capacitance": "1pF",
            },
            "thresholds": {
                "delayPct": float(header_value(header, "input_threshold_pct_rise") or 50),
                "slewLowerPct": float(header_value(header, "slew_lower_threshold_pct_rise") or 20),
                "slewUpperPct": float(header_value(header, "slew_upper_threshold_pct_rise") or 80),
            },
            "site": site,
            "files": {
                "liberty": {"name": LIB_PATH.name, "bytes": LIB_PATH.stat().st_size, "lines": lib_text.count("\n")},
                "lef": {"name": LEF_PATH.name, "bytes": LEF_PATH.stat().st_size, "lines": lef_text.count("\n")},
                "gds": {"name": GDS_PATH.name, "bytes": GDS_PATH.stat().st_size},
                "cdl": {"name": CDL_PATH.name, "bytes": CDL_PATH.stat().st_size, "lines": cdl_text.count("\n")},
                "techLef": {"name": tlef_path.name if tlef_path else "", "bytes": tlef_path.stat().st_size if tlef_path else 0},
            },
        },
        "cells": cells,
        "excerpts": {
            "cell": PREFIX + EXCERPT_CELL,
            "liberty": liberty_excerpt(lib_text),
            "techLef": tech_lef_excerpt(tlef_text),
            "lef": lef_excerpt(lef_text),
            "cdl": cdl_excerpt(cdl_text),
            "netlistInstance": netlist_excerpt(),
        },
        "usage": specimen_usage(),
    }
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps(data, separators=(",", ":")), encoding="utf-8")
    print(f"Wrote {OUT_PATH} ({OUT_PATH.stat().st_size} bytes)")
    lib = data["library"]
    print(f"  library: {lib['cellCount']} cells in {lib['familyCount']} families, site {lib['site']}")
    for short, c in cells.items():
        lay = c["layout"]
        shapes = sum(len(v) for v in lay["layers"].values()) if lay else 0
        print(f"  {short}: area {c['areaUm2']} um2, {c['siteCount']} sites, {len(c['devices'])} transistors, "
              f"{len(c['arcs'])} arcs, {len(c['constraints'])} constraints, layout shapes {shapes}")
    for u in data["usage"]:
        print(f"  usage {u['specimenId']}: {u['logicInstanceCount']} logic cells, {u['distinctCells']} distinct, "
              f"flops {u['flopCount']}, top {[(t['cell'], t['count']) for t in u['top'][:5]]}")
    for key in ("liberty", "techLef", "lef", "cdl"):
        segs = data["excerpts"][key]
        print(f"  excerpt {key}: {[s['id'] for s in segs]}")


if __name__ == "__main__":
    main()
