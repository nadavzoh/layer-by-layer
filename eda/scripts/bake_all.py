#!/usr/bin/env python3
"""
Bake offline SKY130 OpenROAD-flow-scripts outputs into compact static web payloads:
  - public/data/manifest.json
  - public/data/<specimen>/{stages,timing,layout2d,parasitics,power}.json
  - public/models/<specimen>.glb  (binary glTF 2.0 3D extruded SKY130 metal stack)

Run with project virtualenv:
  .venv/bin/python eda/scripts/bake_all.py [specimen1 specimen2 ...]
"""

from __future__ import annotations

import json
import math
import re
import struct
import sys
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import gdstk
import numpy as np

REPO_ROOT = Path(__file__).resolve().parents[2]
EDA_WORK = REPO_ROOT / "eda" / "work"
PDK_DIR = EDA_WORK / "pdk"
PUBLIC_DATA = REPO_ROOT / "public" / "data"
PUBLIC_MODELS = REPO_ROOT / "public" / "models"

ORFS_IMAGE = "openroad/orfs:26Q4-529-gf5504444e"
PDK_NAME = "sky130_fd_sc_hd"
CORNER_NAME = "sky130_fd_sc_hd__tt_025C_1v80"

# Real SkyWater SKY130 stack dimensions (micrometers) & Cleanroom Monograph Dark Silicon palette
SKY130_LAYERS = [
    {"id": "poly", "label": "Polysilicon (poly)", "gds": (66, 20), "z": 0.00, "h": 0.18, "color": "#A78BFA", "kind": "device", "metal": 0.15, "rough": 0.55},
    {"id": "mcon", "label": "Local Contact (mcon)", "gds": (67, 44), "z": 0.18, "h": 0.76, "color": "#CBD5E1", "kind": "via", "metal": 0.70, "rough": 0.30},
    {"id": "li1",  "label": "Local Interconnect (li1)", "gds": (67, 20), "z": 0.94, "h": 0.12, "color": "#F59E0B", "kind": "metal", "metal": 0.55, "rough": 0.35},
    {"id": "via",  "label": "Via 1 (mcon/via)", "gds": (68, 44), "z": 1.06, "h": 0.32, "color": "#E2E8F0", "kind": "via", "metal": 0.75, "rough": 0.25},
    {"id": "met1", "label": "Metal 1 (met1)", "gds": (68, 20), "z": 1.38, "h": 0.36, "color": "#38BDF8", "kind": "metal", "metal": 0.65, "rough": 0.30},
    {"id": "via2", "label": "Via 2 (via2)", "gds": (69, 44), "z": 1.74, "h": 0.27, "color": "#E2E8F0", "kind": "via", "metal": 0.75, "rough": 0.25},
    {"id": "met2", "label": "Metal 2 (met2)", "gds": (69, 20), "z": 2.01, "h": 0.36, "color": "#FB7185", "kind": "metal", "metal": 0.65, "rough": 0.30},
    {"id": "via3", "label": "Via 3 (via3)", "gds": (70, 44), "z": 2.37, "h": 0.42, "color": "#E2E8F0", "kind": "via", "metal": 0.75, "rough": 0.25},
    {"id": "met3", "label": "Metal 3 (met3)", "gds": (70, 20), "z": 2.79, "h": 0.84, "color": "#34D399", "kind": "metal", "metal": 0.65, "rough": 0.30},
    {"id": "via4", "label": "Via 4 (via4)", "gds": (71, 44), "z": 3.63, "h": 0.39, "color": "#E2E8F0", "kind": "via", "metal": 0.75, "rough": 0.25},
    {"id": "met4", "label": "Metal 4 (met4)", "gds": (71, 20), "z": 4.02, "h": 0.84, "color": "#E879F9", "kind": "metal", "metal": 0.65, "rough": 0.30},
    {"id": "met5", "label": "Metal 5 (met5)", "gds": (72, 20), "z": 5.37, "h": 1.26, "color": "#FACC15", "kind": "metal", "metal": 0.70, "rough": 0.28},
]

SPECIMEN_CATALOG: dict[str, dict[str, Any]] = {
    "micro_pipe": {
        "tier": "Micro-Circuit",
        "name": "4-Bit Registered Pipeline",
        "designName": "micro_pipe",
        "tagline": "Every flip-flop, adder, and metal wire legible at once",
        "description": "A custom 2-stage registered 4-bit arithmetic pipeline built through the full SKY130 flow. Pairs a deeper carry-chain path (setup-critical) with a direct register-to-register valid bit (hold-sensitive) on a real two-level clock tree.",
        "license": "MIT (authored for Layer by Layer)",
        "sourceLabel": "eda/designs/micro_pipe/src/micro_pipe.v",
        "maxRectsPerLayer2D": 15000,
        "maxBoxesPerLayer3D": 1800,
        "includeGdsDeviceLayers": True,
    },
    "gcd": {
        "tier": "Reference Block",
        "name": "Greatest Common Divisor (GCD)",
        "designName": "gcd",
        "tagline": "Classic digital block with cell rows, clock tree, and power grid",
        "description": "OpenROAD-flow-scripts' standard Euclid Greatest Common Divisor controller and datapath compiled on SKY130. Large enough to exhibit real placement density, multi-branch clock trees, routing tracks, and spatial IR drop.",
        "license": "BSD-3-Clause (OpenROAD-flow-scripts)",
        "sourceLabel": "OpenROAD-flow-scripts / flow/designs/sky130hd/gcd",
        "maxRectsPerLayer2D": 18000,
        "maxBoxesPerLayer3D": 2600,
        "includeGdsDeviceLayers": True,
    },
    "riscv32i": {
        "tier": "Core Block",
        "name": "RISC-V RV32I Processor Core",
        "designName": "riscv",
        "tagline": "Full 32-bit CPU core at chip-block scale",
        "description": "A complete 32-bit RISC-V integer processor core (ALU, register file, control decoder, datapath) compiled on SKY130. Shows real chip-scale floorplan density, deep clock distribution, multi-layer routing congestion, and power-grid drop.",
        "license": "Apache-2.0 (OpenROAD-flow-scripts riscv32i)",
        "sourceLabel": "OpenROAD-flow-scripts / flow/designs/sky130hd/riscv32i",
        "maxRectsPerLayer2D": 14000,
        "maxBoxesPerLayer3D": 1800,
        "includeGdsDeviceLayers": False,
    },
}


# ---------------------------------------------------------------------------
# LEF & Liberty Parsers
# ---------------------------------------------------------------------------

def parse_lef_macros(lef_path: Path) -> dict[str, tuple[float, float]]:
    """Return mapping master_name -> (width_um, height_um) from merged LEF."""
    sizes: dict[str, tuple[float, float]] = {}
    if not lef_path.exists():
        return sizes
    cur_macro: str | None = None
    re_macro = re.compile(r"^\s*MACRO\s+(\S+)")
    re_size = re.compile(r"^\s*SIZE\s+([0-9.]+)\s+BY\s+([0-9.]+)")
    with lef_path.open("r", encoding="utf-8", errors="ignore") as f:
        for line in f:
            m = re_macro.match(line)
            if m:
                cur_macro = m.group(1)
                continue
            if cur_macro:
                ms = re_size.match(line)
                if ms:
                    sizes[cur_macro] = (float(ms.group(1)), float(ms.group(2)))
                    cur_macro = None
    return sizes


def parse_liberty_sample(lib_path: Path, cell_name: str = "sky130_fd_sc_hd__nand2_1") -> dict[str, Any]:
    """Extract a real cell_rise NLDM delay lookup table from the SKY130 Liberty file."""
    text = lib_path.read_text(encoding="utf-8", errors="ignore")
    marker = f'cell ("{cell_name}")'
    idx = text.find(marker)
    if idx < 0:
        marker = f"cell ({cell_name})"
        idx = text.find(marker)
    block = text[idx : idx + 25000] if idx >= 0 else text[:25000]

    # Find first cell_rise table
    cr_idx = block.find("cell_rise")
    snippet = block[max(0, cr_idx - 220) : cr_idx + 1200] if cr_idx >= 0 else block[:1200]
    cr_block = block[cr_idx : cr_idx + 2200] if cr_idx >= 0 else ""

    def extract_nums(key: str, src: str) -> list[float]:
        m = re.search(rf'{key}\s*\(\s*"([^"]+)"\s*\)', src)
        if not m:
            return []
        return [round(float(x.strip()), 4) for x in m.group(1).split(",") if x.strip()]

    slews = extract_nums("index_1", cr_block)
    caps = extract_nums("index_2", cr_block)

    delays: list[list[float]] = []
    vm = re.search(r"values\s*\((.*?)\);", cr_block, flags=re.S)
    if vm:
        for row_str in re.findall(r'"([^"]+)"', vm.group(1)):
            vals = [round(float(x.strip()), 4) for x in row_str.split(",") if x.strip()]
            if vals:
                delays.append(vals)

    # Trim to 5x5 representative grid if 7x7 so table reads cleanly while keeping exact Liberty values
    if len(slews) >= 6 and len(caps) >= 6 and len(delays) >= 6:
        idxs = [0, 1, 3, 5, min(6, len(slews) - 1)]
        slews = [slews[i] for i in idxs if i < len(slews)]
        c_idxs = [0, 1, 3, 5, min(6, len(caps) - 1)]
        caps = [caps[j] for j in c_idxs if j < len(caps)]
        delays = [[delays[i][j] for j in c_idxs if j < len(delays[i])] for i in idxs if i < len(delays)]

    # Clean snippet lines for display
    rel_pin_m = re.search(r'related_pin\s*:\s*"([^"]+)"', snippet)
    related_pin = rel_pin_m.group(1) if rel_pin_m else "A"

    clean_snippet_lines = []
    if cr_idx >= 0:
        end_cr = cr_block.find("}")
        raw_cr = cr_block[: end_cr + 1] if end_cr > 0 else cr_block[:700]
        clean_snippet_lines = [ln.rstrip() for ln in raw_cr.splitlines()[:24]]
    raw_snippet = "\n".join(clean_snippet_lines)

    return {
        "cellName": cell_name,
        "pinName": "Y",
        "relatedPin": related_pin,
        "corner": CORNER_NAME,
        "tableKind": "cell_rise (NLDM 2D delay table)",
        "inputSlewsNs": slews,
        "outputCapsPf": caps,
        "delaysNs": delays,
        "rawSnippet": raw_snippet,
    }


# ---------------------------------------------------------------------------
# Categorization Helpers
# ---------------------------------------------------------------------------

def classify_cell(master: str, instance_name: str = "") -> str:
    m = master.lower()
    if any(k in m for k in ("fill", "decap", "tap", "diode")):
        return "tap_decap"
    if any(k in m for k in ("df", "sd", "dl", "latch")):
        return "ff"
    if "clk" in m or instance_name.startswith("clkbuf") or instance_name.startswith("clkload"):
        return "clock"
    if any(k in m for k in ("__buf_", "__dly", "__inv_")):
        return "buffer"
    return "comb"


def short_master(master: str) -> str:
    return master.replace("sky130_fd_sc_hd__", "")


# ---------------------------------------------------------------------------
# DEF Parser (Cells, Pins, Signal/Clock/Power Routed Metal Rects)
# ---------------------------------------------------------------------------

def parse_def(def_path: Path, macro_sizes: dict[str, tuple[float, float]]) -> dict[str, Any]:
    """Parse OpenROAD DEF into die/core boxes, cells, pins, and routed metal rectangles tagged with net names."""
    text = def_path.read_text(encoding="utf-8", errors="ignore")

    dbu = 1000.0
    m_dbu = re.search(r"UNITS\s+DISTANCE\s+MICRONS\s+(\d+)", text)
    if m_dbu:
        dbu = float(m_dbu.group(1))

    die_box = [0.0, 0.0, 50.0, 50.0]
    m_die = re.search(r"DIEAREA\s+\(\s*(-?\d+)\s+(-?\d+)\s*\)\s+\(\s*(-?\d+)\s+(-?\d+)\s*\)", text)
    if m_die:
        die_box = [round(int(m_die.group(i)) / dbu, 3) for i in range(1, 5)]

    # Track rows for core bbox
    core_x0, core_y0, core_x1, core_y1 = 1e9, 1e9, -1e9, -1e9
    for rm in re.finditer(r"^ROW\s+\S+\s+\S+\s+(-?\d+)\s+(-?\d+)\s+\S+\s+DO\s+(\d+)\s+BY\s+(\d+)\s+STEP\s+(\d+)", text, flags=re.M):
        rx = int(rm.group(1)) / dbu
        ry = int(rm.group(2)) / dbu
        cnt = int(rm.group(3))
        step = int(rm.group(5)) / dbu
        core_x0 = min(core_x0, rx)
        core_y0 = min(core_y0, ry)
        core_x1 = max(core_x1, rx + cnt * step)
        core_y1 = max(core_y1, ry + 2.72)
    core_box = (
        [round(core_x0, 3), round(core_y0, 3), round(core_x1, 3), round(core_y1, 3)]
        if core_x0 < core_x1
        else die_box
    )

    # COMPONENTS
    cells: list[dict[str, Any]] = []
    cell_coords: dict[str, tuple[float, float]] = {}
    comp_section = re.search(r"COMPONENTS\s+\d+\s*;(.*?)END COMPONENTS", text, flags=re.S)
    filler_count = 0
    if comp_section:
        comp_re = re.compile(
            r"-\s+(\S+)\s+(\S+).*?\+\s+(?:PLACED|FIXED)\s+\(\s*(-?\d+)\s+(-?\d+)\s*\)\s+(\S+)",
            flags=re.S,
        )
        cid = 0
        for entry in comp_section.group(1).split(";"):
            m = comp_re.search(entry)
            if not m:
                continue
            name, master, x_dbu, y_dbu, orient = m.group(1), m.group(2), int(m.group(3)), int(m.group(4)), m.group(5)
            cat = classify_cell(master, name)
            w, h = macro_sizes.get(master, (1.38, 2.72))
            x_um = round(x_dbu / dbu, 3)
            y_um = round(y_dbu / dbu, 3)
            # Clean DEF escaped instance names for lookup
            clean_name = name.replace("\\", "")
            cell_coords[clean_name] = (round(x_um + w * 0.5, 3), round(y_um + h * 0.5, 3))
            if cat == "tap_decap":
                filler_count += 1
                continue
            cells.append({
                "id": cid,
                "name": clean_name,
                "master": master,
                "shortMaster": short_master(master),
                "category": cat,
                "x": x_um,
                "y": y_um,
                "w": round(w, 3),
                "h": round(h, 3),
                "orient": orient,
            })
            cid += 1

    # PINS
    pins: list[dict[str, Any]] = []
    pins_sec = re.search(r"PINS\s+\d+\s*;(.*?)END PINS", text, flags=re.S)
    if pins_sec:
        for entry in pins_sec.group(1).split(";"):
            pm = re.search(r"-\s+(\S+)\s+\+\s+NET\s+(\S+)", entry)
            if not pm:
                continue
            pname = pm.group(1).replace("\\", "")
            dm = re.search(r"\+\s+DIRECTION\s+(INPUT|OUTPUT|INOUT)", entry)
            direction = dm.group(1) if dm else "INOUT"
            lm = re.search(r"\+\s+LAYER\s+(\S+)", entry)
            layer = lm.group(1) if lm else "met2"
            plm = re.search(r"\+\s+(?:PLACED|FIXED)\s+\(\s*(-?\d+)\s+(-?\d+)\s*\)", entry)
            if plm:
                pins.append({
                    "name": pname,
                    "direction": direction,
                    "x": round(int(plm.group(1)) / dbu, 3),
                    "y": round(int(plm.group(2)) / dbu, 3),
                    "layer": layer,
                })

    # Routed NETS + SPECIALNETS
    metal_default_width = {
        "li1": 0.17, "met1": 0.14, "met2": 0.14, "met3": 0.30, "met4": 0.30, "met5": 1.60
    }
    via_half = {"mcon": 0.10, "via": 0.13, "via2": 0.14, "via3": 0.18, "via4": 0.45}

    rects_by_layer: dict[str, list[list[float]]] = defaultdict(list)
    nets_meta: list[dict[str, Any]] = []
    net_wirelength: dict[str, float] = defaultdict(float)
    metal_usage: dict[str, dict[str, float]] = defaultdict(lambda: {"segments": 0, "wirelength": 0.0})

    def via_name_to_layer(vname: str) -> str:
        vl = vname.lower()
        if "mcon" in vl or "licon" in vl:
            return "mcon"
        if "via4" in vl or "m4_m5" in vl or "l4_l5" in vl:
            return "via4"
        if "via3" in vl or "m3_m4" in vl or "l3_l4" in vl:
            return "via3"
        if "via2" in vl or "m2_m3" in vl or "l2_l3" in vl:
            return "via2"
        return "via"

    def parse_routing_section(section_text: str, is_special: bool) -> None:
        for entry in section_text.split(";"):
            entry = entry.strip()
            if not entry.startswith("- "):
                continue
            header_m = re.match(r"-\s+(\S+)", entry)
            if not header_m:
                continue
            raw_net = header_m.group(1)
            net_name = raw_net.replace("\\", "")
            is_power = is_special or net_name in ("VDD", "VSS", "VPWR", "VGND")
            is_clock = (not is_power) and ("clk" in net_name.lower() or "clock" in net_name.lower())

            # Count fanout from pin connections before + ROUTED
            conn_part = entry.split("+ ROUTED")[0] if "+ ROUTED" in entry else entry
            conn_count = max(1, len(re.findall(r"\(\s*\S+\s+\S+\s*\)", conn_part)) - 1)

            net_id = len(nets_meta)
            layers_used: set[str] = set()
            bx0, by0, bx1, by1 = 1e9, 1e9, -1e9, -1e9

            # Find all routed segments: (+ ROUTED | NEW) <layer> [<width>] ( x y ) ...
            route_pos = entry.find("+ ROUTED")
            if route_pos >= 0:
                route_str = entry[route_pos + len("+ ROUTED") :]
                # Strip trailing + USE / + PROPERTY if any
                route_str = re.split(r"\+\s+(?:USE|SOURCE|FIXEDBUMP|ORIGINAL|PROPERTY)", route_str)[0]
                branches = re.split(r"\bNEW\b", route_str)
                for br in branches:
                    tokens = br.strip().split()
                    if not tokens:
                        continue
                    layer = tokens[0]
                    if layer not in metal_default_width:
                        continue
                    idx = 1
                    width_um = metal_default_width[layer]
                    if idx < len(tokens) and tokens[idx].isdigit():
                        width_um = max(metal_default_width[layer], int(tokens[idx]) / dbu)
                        idx += 1
                    # Skip + SHAPE ...
                    while idx < len(tokens) and tokens[idx] in ("+", "SHAPE", "STRIPE", "FOLLOWPIN", "RING", "PADPIN", "BLOCKPIN", "TAPER", "TAPERRULE"):
                        idx += 1
                        if idx < len(tokens) and tokens[idx - 1] == "TAPERRULE":
                            idx += 1

                    # Parse coordinate tuples, RECT patches, and vias
                    pts: list[tuple[float, float]] = []
                    cur_x, cur_y = 0.0, 0.0
                    rest = " ".join(tokens[idx:])
                    pos = 0
                    expect_rect = False
                    while pos < len(rest):
                        if rest[pos].isspace():
                            pos += 1
                            continue
                        if rest[pos] == "(":
                            endp = rest.find(")", pos)
                            if endp < 0:
                                break
                            parts = rest[pos + 1 : endp].strip().split()
                            pos = endp + 1
                            if expect_rect:
                                expect_rect = False
                                if len(parts) >= 4:
                                    dx0, dy0, dx1, dy1 = (
                                        int(parts[0]) / dbu,
                                        int(parts[1]) / dbu,
                                        int(parts[2]) / dbu,
                                        int(parts[3]) / dbu,
                                    )
                                    rx0, ry0 = cur_x + min(dx0, dx1), cur_y + min(dy0, dy1)
                                    rx1, ry1 = cur_x + max(dx0, dx1), cur_y + max(dy0, dy1)
                                    rects_by_layer[layer].append([
                                        round(rx0, 3), round(ry0, 3), round(rx1, 3), round(ry1, 3), net_id
                                    ])
                                    layers_used.add(layer)
                                    bx0, by0 = min(bx0, rx0), min(by0, ry0)
                                    bx1, by1 = max(bx1, rx1), max(by1, ry1)
                                continue
                            if len(parts) >= 2:
                                nx = cur_x if parts[0] == "*" else int(parts[0]) / dbu
                                ny = cur_y if parts[1] == "*" else int(parts[1]) / dbu
                                cur_x, cur_y = nx, ny
                                pts.append((cur_x, cur_y))
                        else:
                            endw = pos
                            while endw < len(rest) and not rest[endw].isspace() and rest[endw] != "(":
                                endw += 1
                            tok = rest[pos:endw]
                            pos = endw
                            if tok == "RECT":
                                expect_rect = True
                            elif tok in ("+", "MASK", "VIRTUAL", "TAPER", "TAPERRULE"):
                                continue
                            elif pts:
                                vlayer = via_name_to_layer(tok)
                                vh = via_half.get(vlayer, 0.14)
                                vx, vy = pts[-1]
                                rects_by_layer[vlayer].append([
                                    round(vx - vh, 3), round(vy - vh, 3),
                                    round(vx + vh, 3), round(vy + vh, 3),
                                    net_id,
                                ])
                    hw = width_um * 0.5
                    for i in range(len(pts) - 1):
                        x0, y0 = pts[i]
                        x1, y1 = pts[i + 1]
                        # Defense-in-depth: only draw orthogonal Manhattan wire segments
                        if abs(x1 - x0) > 0.05 and abs(y1 - y0) > 0.05:
                            continue
                        rx0, ry0 = min(x0, x1) - hw, min(y0, y1) - hw
                        rx1, ry1 = max(x0, x1) + hw, max(y0, y1) + hw
                        rects_by_layer[layer].append([
                            round(rx0, 3), round(ry0, 3), round(rx1, 3), round(ry1, 3), net_id
                        ])
                        layers_used.add(layer)
                        bx0, by0 = min(bx0, rx0), min(by0, ry0)
                        bx1, by1 = max(bx1, rx1), max(by1, ry1)
                        seg_len = abs(x1 - x0) + abs(y1 - y0)
                        net_wirelength[net_name] += seg_len
                        if not is_power:
                            metal_usage[layer]["segments"] += 1
                            metal_usage[layer]["wirelength"] += seg_len

            if bx0 > bx1:
                bx0, by0, bx1, by1 = die_box
            nets_meta.append({
                "id": net_id,
                "name": net_name,
                "isClock": is_clock,
                "isPower": is_power,
                "totalCapFf": 0.0,
                "totalResOhm": 0.0,
                "couplingCapFf": 0.0,
                "fanout": conn_count,
                "layersUsed": sorted(layers_used),
                "bbox": [round(bx0, 2), round(by0, 2), round(bx1, 2), round(by1, 2)],
            })

    sp_sec = re.search(r"SPECIALNETS\s+\d+\s*;(.*?)END SPECIALNETS", text, flags=re.S)
    if sp_sec:
        parse_routing_section(sp_sec.group(1), is_special=True)

    nets_sec = re.search(r"(?<!SPECIAL)NETS\s+\d+\s*;(.*?)END NETS", text, flags=re.S)
    if nets_sec:
        parse_routing_section(nets_sec.group(1), is_special=False)

    return {
        "dieBox": die_box,
        "coreBox": core_box,
        "cells": cells,
        "cellCoords": cell_coords,
        "fillerCount": filler_count,
        "pins": pins,
        "nets": nets_meta,
        "rectsByLayer": dict(rects_by_layer),
        "metalUsage": {k: {"segments": int(v["segments"]), "wirelengthUm": round(v["wirelength"], 2)} for k, v in metal_usage.items()},
        "totalWirelengthUm": round(sum(v["wirelength"] for v in metal_usage.values()), 2),
    }


# ---------------------------------------------------------------------------
# GDSII Extractor via gdstk (for true transistor poly & local interconnect)
# ---------------------------------------------------------------------------

def extract_gds_layer_rects(
    gds_path: Path,
    target_layers: set[tuple[int, int]],
    active_cell_boxes: list[tuple[float, float, float, float]] | None = None,
    max_per_layer: int = 12000,
) -> dict[tuple[int, int], list[list[float]]]:
    """Read real SKY130 GDSII polygons via gdstk and flatten bounding boxes for requested layers."""
    result: dict[tuple[int, int], list[list[float]]] = defaultdict(list)
    if not gds_path.exists():
        return result
    lib = gdstk.read_gds(str(gds_path))
    tops = lib.top_level()
    if not tops:
        return result
    top = tops[0]
    flat = top.copy("_flat_tmp")
    flat.flatten()

    # Optional spatial grid index over real non-filler cells so filler/tap dummy shapes do not overwhelm active gates
    cell_grid: dict[tuple[int, int], list[tuple[float, float, float, float]]] = defaultdict(list)
    grid_step = 4.0
    if active_cell_boxes:
        for bx0, by0, bx1, by1 in active_cell_boxes:
            gx0, gy0 = int(bx0 // grid_step), int(by0 // grid_step)
            gx1, gy1 = int(bx1 // grid_step), int(by1 // grid_step)
            for gx in range(gx0, gx1 + 1):
                for gy in range(gy0, gy1 + 1):
                    cell_grid[(gx, gy)].append((bx0, by0, bx1, by1))

    def inside_active(x0: float, y0: float, x1: float, y1: float) -> bool:
        if not active_cell_boxes:
            return True
        mx, my = (x0 + x1) * 0.5, (y0 + y1) * 0.5
        for bx0, by0, bx1, by1 in cell_grid.get((int(mx // grid_step), int(my // grid_step)), ()):
            if bx0 <= mx <= bx1 and by0 <= my <= by1:
                return True
        return False

    for poly in flat.polygons:
        key = (int(poly.layer), int(poly.datatype))
        if key not in target_layers:
            continue
        bb = poly.bounding_box()
        if bb is None:
            continue
        (x0, y0), (x1, y1) = bb
        if (x1 - x0) < 0.02 or (y1 - y0) < 0.02:
            continue
        if not inside_active(float(x0), float(y0), float(x1), float(y1)):
            continue
        result[key].append([round(float(x0), 3), round(float(y0), 3), round(float(x1), 3), round(float(y1), 3), -1])

    for key, rects in list(result.items()):
        cap = min(max_per_layer, 1600 if key == (67, 44) else max_per_layer)
        if len(rects) > cap:
            step = max(1, len(rects) // cap)
            result[key] = rects[::step][:cap]
    return dict(result)


# ---------------------------------------------------------------------------
# SPEF Parser (OpenRCX Parasitics -> Net Stats + RC Graphs)
# ---------------------------------------------------------------------------

def parse_spef(spef_path: Path) -> dict[str, Any]:
    """Parse IEEE 1481 SPEF from OpenRCX for net RC totals and featured RC graphs."""
    if not spef_path.exists():
        return {"excerpt": "", "netStats": {}, "featuredGraphs": [], "totalNets": 0}

    text = spef_path.read_text(encoding="utf-8", errors="ignore")
    lines = text.splitlines()

    # Build a pedagogical excerpt (header + name map slice + first interesting *D_NET)
    excerpt_lines: list[str] = []
    for ln in lines[:22]:
        excerpt_lines.append(ln)
    excerpt_lines.append("...")
    dnet_start = next((i for i, ln in enumerate(lines) if ln.startswith("*D_NET ")), -1)
    if dnet_start >= 0:
        for ln in lines[dnet_start : min(len(lines), dnet_start + 34)]:
            excerpt_lines.append(ln)

    # Parse NAME_MAP
    name_map: dict[str, str] = {}
    in_map = False
    for ln in lines:
        if ln.startswith("*NAME_MAP"):
            in_map = True
            continue
        if in_map:
            if not ln.strip() or ln.startswith("*PORTS") or ln.startswith("*D_NET"):
                in_map = False
                continue
            parts = ln.strip().split(None, 1)
            if len(parts) == 2:
                name_map[parts[0]] = parts[1].replace("\\", "")

    def resolve(tok: str) -> str:
        if ":" in tok:
            left, right = tok.split(":", 1)
            return f"{name_map.get(left, left.replace(chr(92), ''))}:{right}"
        return name_map.get(tok, tok.replace("\\", ""))

    # Cap unit check (PF -> fF = *1000)
    cap_to_ff = 1000.0
    if "*C_UNIT 1 FF" in text:
        cap_to_ff = 1.0

    net_stats: dict[str, dict[str, float]] = {}
    candidate_graphs: list[dict[str, Any]] = []

    blocks = text.split("*D_NET ")
    for blk in blocks[1:]:
        blines = blk.splitlines()
        if not blines:
            continue
        hdr = blines[0].strip().split()
        if len(hdr) < 2:
            continue
        net_name = resolve(hdr[0])
        try:
            total_cap_ff = float(hdr[1]) * cap_to_ff
        except ValueError:
            total_cap_ff = 0.0

        section = ""
        ground_cap_ff = 0.0
        coupling_cap_ff = 0.0
        total_res_ohm = 0.0

        nodes_cap: dict[str, float] = defaultdict(float)
        node_kinds: dict[str, str] = {}
        resistors: list[dict[str, Any]] = []
        couplings: list[dict[str, Any]] = []

        for ln in blines[1:]:
            s = ln.strip()
            if not s or s == "*END":
                if s == "*END":
                    break
                continue
            if s in ("*CONN", "*CAP", "*RES"):
                section = s
                continue
            parts = s.split()
            if section == "*CONN" and len(parts) >= 3:
                nid = resolve(parts[1])
                direction = parts[2]
                node_kinds[nid] = "driver" if direction == "O" or (parts[0] == "*P" and direction == "I") else "sink"
            elif section == "*CAP" and len(parts) >= 3:
                if len(parts) == 3:
                    nid = resolve(parts[1])
                    val = float(parts[2]) * cap_to_ff
                    ground_cap_ff += val
                    nodes_cap[nid] += val
                elif len(parts) >= 4:
                    n1 = resolve(parts[1])
                    n2 = resolve(parts[2])
                    val = float(parts[3]) * cap_to_ff
                    coupling_cap_ff += val
                    neighbor = n2.split(":")[0]
                    if neighbor != net_name:
                        couplings.append({"node": n1, "neighborNet": neighbor, "capFf": round(val, 4)})
            elif section == "*RES" and len(parts) >= 4:
                n1 = resolve(parts[1])
                n2 = resolve(parts[2])
                val = float(parts[3])
                total_res_ohm += val
                resistors.append({"from": n1, "to": n2, "resOhm": round(val, 3)})

        net_stats[net_name] = {
            "totalCapFf": round(total_cap_ff, 3),
            "groundCapFf": round(ground_cap_ff, 3),
            "couplingCapFf": round(coupling_cap_ff, 3),
            "totalResOhm": round(total_res_ohm, 2),
        }

        # Keep rich, readable nets (2..18 resistors, has coupling caps) for interactive Extraction graph
        if 1 <= len(resistors) <= 28 and len(couplings) >= 1 and len(candidate_graphs) < 80:
            all_nodes = set(nodes_cap.keys()) | set(node_kinds.keys())
            for r in resistors:
                all_nodes.add(r["from"])
                all_nodes.add(r["to"])
            nodes_list = [
                {
                    "id": nid,
                    "kind": node_kinds.get(nid, "steiner"),
                    "groundCapFf": round(nodes_cap.get(nid, 0.0), 4),
                }
                for nid in sorted(all_nodes)
            ]
            # Aggregate multiple couplings to same neighbor+node
            candidate_graphs.append({
                "netName": net_name,
                "totalCapFf": round(total_cap_ff, 3),
                "groundCapFf": round(ground_cap_ff, 3),
                "couplingCapFf": round(coupling_cap_ff, 3),
                "totalResOhm": round(total_res_ohm, 2),
                "nodes": nodes_list[:24],
                "resistors": resistors[:28],
                "couplings": sorted(couplings, key=lambda c: -c["capFf"])[:12],
            })

    # Rank featured nets: prefer interesting signal/clock nets with moderate node count and high coupling
    candidate_graphs.sort(key=lambda g: (-(g["couplingCapFf"] * 2.0 + g["totalCapFf"]), len(g["nodes"])))
    featured = candidate_graphs[:12]

    caps_list = [v["totalCapFf"] for v in net_stats.values() if v["totalCapFf"] > 0]
    total_g = sum(v["groundCapFf"] for v in net_stats.values())
    total_c = sum(v["couplingCapFf"] for v in net_stats.values())
    ratio = round(100.0 * total_c / max(1e-6, total_g + total_c), 1)

    return {
        "spefExcerpt": "\n".join(excerpt_lines),
        "netStats": net_stats,
        "totalNetsExtracted": len(net_stats),
        "medianCapFf": round(float(np.median(caps_list)), 3) if caps_list else 0.0,
        "maxCapFf": round(float(max(caps_list)), 3) if caps_list else 0.0,
        "totalCouplingRatioPct": ratio,
        "featuredNets": featured,
    }


# ---------------------------------------------------------------------------
# OpenSTA Timing Parser
# ---------------------------------------------------------------------------

def parse_sta_paths(
    rpt_path: Path,
    kind: str,
    clock_period_ns: float,
    cell_coords: dict[str, tuple[float, float]],
    limit: int = 8,
) -> tuple[list[dict[str, Any]], str]:
    """Parse OpenSTA `report_checks -format full_clock_expanded` into structured timing paths."""
    if not rpt_path.exists():
        return [], ""
    text = rpt_path.read_text(encoding="utf-8", errors="ignore")
    blocks = re.split(r"(?=^Startpoint:)", text, flags=re.M)
    paths: list[dict[str, Any]] = []
    raw_first = ""

    for blk in blocks:
        if not blk.strip().startswith("Startpoint:"):
            continue
        if not raw_first:
            raw_first = "\n".join(blk.strip().splitlines()[:60])

        sm = re.search(r"Startpoint:\s+(\S+)", blk)
        em = re.search(r"Endpoint:\s+(\S+)", blk)
        gm = re.search(r"Path Group:\s+(\S+)", blk)
        if not sm or not em:
            continue
        startpoint = sm.group(1).replace("\\", "")
        endpoint = em.group(1).replace("\\", "")
        clk_name = gm.group(1) if gm else "core_clock"

        # Split arrival section and required section
        lines = blk.splitlines()
        in_table = False
        section = "arrival"
        stages: list[dict[str, Any]] = []

        data_arrival = 0.0
        data_required = 0.0
        slack_ns = 0.0
        launch_clk_ns = 0.0
        capture_clk_ns = 0.0
        lib_constraint_ns = 0.0
        pending_net = ""

        # Regex for pin timing lines:
        # optional fanout, optional cap, optional slew, delay, time, edge (^/v), pin_desc
        pin_re = re.compile(
            r"^\s*(?:(\d+)\s+)?(?:([0-9.]+)\s+)?(?:([0-9.]+)\s+)?(-?[0-9.]+)\s+(-?[0-9.]+)\s+([\^v])\s+(\S+)(?:\s+\(([^)]+)\))?"
        )
        net_re = re.compile(r"^\s+(\S+)\s+\(net\)\s*$")

        for ln in lines:
            if ln.startswith("---"):
                in_table = True
                continue
            if not in_table:
                continue

            if "data arrival time" in ln and section == "arrival":
                m_val = re.search(r"(-?[0-9.]+)\s+data arrival time", ln)
                if m_val:
                    data_arrival = abs(float(m_val.group(1)))
                section = "required"
                continue
            if "data required time" in ln and section == "required":
                m_val = re.search(r"(-?[0-9.]+)\s+data required time", ln)
                if m_val:
                    data_required = float(m_val.group(1))
                section = "summary"
                continue
            if "slack (" in ln:
                m_val = re.search(r"(-?[0-9.]+)\s+slack\s+\(", ln)
                if m_val:
                    slack_ns = float(m_val.group(1))
                continue
            if "library setup time" in ln or "library hold time" in ln or "library recovery time" in ln or "library removal time" in ln:
                m_val = re.search(r"(-?[0-9.]+)\s+(-?[0-9.]+)\s+library", ln)
                if m_val:
                    lib_constraint_ns = abs(float(m_val.group(1)))
                continue

            nm = net_re.match(ln)
            if nm and section == "arrival":
                pending_net = nm.group(1).replace("\\", "")
                if stages:
                    stages[-1]["netName"] = pending_net
                continue

            pm = pin_re.match(ln)
            if not pm:
                continue

            fanout = int(pm.group(1)) if pm.group(1) else 0
            cap_pf = float(pm.group(2)) if pm.group(2) else 0.0
            slew_ns = float(pm.group(3)) if pm.group(3) else 0.0
            delay_ns = float(pm.group(4))
            arrival_ns = float(pm.group(5))
            edge = pm.group(6)
            pin_full = pm.group(7).replace("\\", "")
            cell_type = pm.group(8) or ""

            if section == "required":
                # Capture clock leaf pin gives capture clock latency
                if "/CLK" in pin_full:
                    capture_clk_ns = arrival_ns - (clock_period_ns if kind == "setup" else 0.0)
                continue

            if section != "arrival":
                continue

            # Determine stage kind
            inst_name = pin_full.rsplit("/", 1)[0] if "/" in pin_full else pin_full
            pin_port = pin_full.rsplit("/", 1)[1] if "/" in pin_full else ""

            if cell_type == "in" or cell_type == "out":
                st_kind = "port"
            elif "/CLK" in pin_full and inst_name == startpoint:
                launch_clk_ns = arrival_ns
                st_kind = "launch_ff"
            elif inst_name == startpoint:
                st_kind = "launch_ff"
            elif inst_name == endpoint:
                st_kind = "capture_ff"
            elif "clkbuf" in inst_name or "clk" in cell_type.lower():
                st_kind = "clock"
            else:
                st_kind = "comb"

            # Keep output pins of gates/FFs plus capture endpoint D pin (avoid doubling A + Y of same gate while preserving total stage delay!)
            # Actually keeping output pin (or D/RESET_B on capture FF, or input port) with combined gate+wire delay makes path crystal clear!
            is_input_pin_of_gate = (
                st_kind in ("clock", "comb")
                and pin_port in ("A", "A1", "A2", "A3", "B", "B1", "B2", "C", "C1", "CIN", "S", "S0", "S1", "D")
            )
            if is_input_pin_of_gate:
                # Accumulate tiny wire delay into next output stage
                continue
            if st_kind == "launch_ff" and pin_port == "CLK":
                launch_clk_ns = arrival_ns
                continue

            coords = cell_coords.get(inst_name)
            st_entry: dict[str, Any] = {
                "pin": pin_full,
                "instanceName": inst_name,
                "cellType": cell_type,
                "shortCell": short_master(cell_type) if cell_type else pin_full,
                "netName": "",
                "edge": edge,
                "fanout": fanout,
                "capPf": round(cap_pf, 5),
                "slewNs": round(slew_ns, 4),
                "delayNs": round(delay_ns, 4),
                "arrivalNs": round(arrival_ns, 4),
                "kind": st_kind,
            }
            if coords:
                st_entry["xUm"] = coords[0]
                st_entry["yUm"] = coords[1]
            stages.append(st_entry)

        if not stages:
            continue

        comb_count = sum(1 for s in stages if s["kind"] == "comb")
        skew_ns = round(capture_clk_ns - launch_clk_ns, 4)
        paths.append({
            "id": f"{kind}_{len(paths) + 1}",
            "kind": kind,
            "startpoint": startpoint,
            "endpoint": endpoint,
            "clockName": clk_name,
            "clockPeriodNs": round(clock_period_ns, 4),
            "launchClockNs": round(launch_clk_ns, 4),
            "captureClockNs": round(capture_clk_ns, 4),
            "clockSkewNs": skew_ns,
            "dataArrivalNs": round(data_arrival, 4),
            "dataRequiredNs": round(data_required, 4),
            "libraryConstraintNs": round(lib_constraint_ns, 4),
            "slackNs": round(slack_ns, 4),
            "logicLevels": comb_count,
            "stages": stages,
        })
        if len(paths) >= limit:
            break

    return paths, raw_first


def parse_sta_summary_and_hist(summary_path: Path, endpoints_path: Path) -> tuple[dict[str, float], list[dict[str, Any]]]:
    summary = {"wnsSetupNs": 0.0, "tnsSetupNs": 0.0, "wnsHoldNs": 0.0, "tnsHoldNs": 0.0, "worstSlackMax": 0.0, "worstSlackMin": 0.0}
    if summary_path.exists():
        txt = summary_path.read_text(encoding="utf-8", errors="ignore")
        for key, pat in [
            ("wnsSetupNs", r"wns max\s+(-?[0-9.]+)"),
            ("tnsSetupNs", r"tns max\s+(-?[0-9.]+)"),
            ("worstSlackMax", r"worst slack max\s+(-?[0-9.]+)"),
            ("worstSlackMin", r"worst slack min\s+(-?[0-9.]+)"),
        ]:
            m = re.search(pat, txt)
            if m:
                summary[key] = float(m.group(1))
        # Use actual worst slack max/min as displayed WNS when all paths meet timing (so users see positive margin!)
        summary["wnsSetupNs"] = summary["worstSlackMax"]
        summary["wnsHoldNs"] = summary["worstSlackMin"]

    slacks: list[float] = []
    if endpoints_path.exists():
        for ln in endpoints_path.read_text(encoding="utf-8", errors="ignore").splitlines():
            m = re.search(r"(-?[0-9]+\.[0-9]+)\s*$", ln.strip())
            if m and not ln.startswith("Startpoint") and not ln.startswith("---"):
                slacks.append(float(m.group(1)))

    hist: list[dict[str, Any]] = []
    if slacks:
        lo, hi = min(slacks), max(slacks)
        if abs(hi - lo) < 0.05:
            hi = lo + 0.5
        bins = 10
        edges = np.linspace(lo, hi, bins + 1)
        counts, _ = np.histogram(slacks, bins=edges)
        for i in range(bins):
            a, b = float(edges[i]), float(edges[i + 1])
            hist.append({
                "minNs": round(a, 3),
                "maxNs": round(b, 3),
                "label": f"{a:.2f}-{b:.2f}",
                "count": int(counts[i]),
            })
    return summary, hist


def annotate_sdc(sdc_path: Path) -> tuple[list[dict[str, str]], str, float]:
    """Read real SDC file and attach plain-English annotations to key commands."""
    if not sdc_path.exists():
        return [], "core_clock", 10.0
    lines = sdc_path.read_text(encoding="utf-8", errors="ignore").splitlines()
    clk_name = "core_clock"
    clk_period = 10.0
    annotated: list[dict[str, str]] = []

    for raw in lines:
        s = raw.strip()
        if not s or s.startswith("#"):
            continue
        if "create_clock" in s:
            pm = re.search(r"-period\s+([0-9.]+)", s)
            nm = re.search(r"-name\s+(\S+)", s)
            if pm:
                clk_period = float(pm.group(1))
            if nm:
                clk_name = nm.group(1)
            expl = f"Defines the target clock period ({clk_period} ns, or {1000.0 / clk_period:.0f} MHz) on the clock input port."
        elif "set_propagated_clock" in s:
            expl = "Tells OpenSTA to use real routed clock-tree delays instead of an ideal zero-delay clock."
        elif "set_input_delay" in s:
            expl = "Models how late an external signal arrives at a chip input pin relative to the clock edge."
        elif "set_output_delay" in s:
            expl = "Reserves time before the next clock edge for external logic outside this block to capture outputs."
        elif "set_clock_uncertainty" in s:
            expl = "Adds safety margin for clock jitter and modeling uncertainty."
        elif "set_driving_cell" in s or "set_input_transition" in s:
            expl = "Specifies the input slew (rise/fall sharpness) driven into primary input pins."
        elif "set_load" in s:
            expl = "Specifies the external capacitive load that output ports must charge and discharge."
        elif "current_design" in s:
            expl = "Selects the top-level hardware module to which these timing constraints apply."
        else:
            expl = "Standard Synopsys Design Constraint (SDC) directive applied during synthesis and signoff."
        annotated.append({"line": s, "explanation": expl})
        if len(annotated) >= 18:
            break
    return annotated, clk_name, clk_period


# ---------------------------------------------------------------------------
# Power & PDNSim IR-Drop Parser
# ---------------------------------------------------------------------------

def parse_power_and_ir(
    power_rpt: Path,
    ir_rpt: Path,
    ir_csv: Path,
    die_box: list[float],
) -> dict[str, Any]:
    raw_pwr = power_rpt.read_text(encoding="utf-8", errors="ignore").strip() if power_rpt.exists() else ""
    internal_mw = switching_mw = leakage_mw = total_mw = 0.0
    m_tot = re.search(r"^Total\s+([0-9.eE+-]+)\s+([0-9.eE+-]+)\s+([0-9.eE+-]+)\s+([0-9.eE+-]+)", raw_pwr, flags=re.M)
    if m_tot:
        internal_mw = round(float(m_tot.group(1)) * 1000.0, 5)
        switching_mw = round(float(m_tot.group(2)) * 1000.0, 5)
        leakage_mw = round(float(m_tot.group(3)) * 1000.0, 6)
        total_mw = round(float(m_tot.group(4)) * 1000.0, 5)

    worst_mv = avg_mv = 0.0
    if ir_rpt.exists():
        itxt = ir_rpt.read_text(encoding="utf-8", errors="ignore")
        mw = re.search(r"Worstcase IR drop\s*:\s*([0-9.eE+-]+)", itxt)
        ma = re.search(r"Average IR drop\s*:\s*([0-9.eE+-]+)", itxt)
        if mw:
            worst_mv = round(float(mw.group(1)) * 1000.0, 4)
        if ma:
            avg_mv = round(float(ma.group(1)) * 1000.0, 4)

    cols, rows = 24, 24
    grid_vals = np.zeros((rows, cols), dtype=np.float64)
    grid_cnt = np.zeros((rows, cols), dtype=np.int32)
    x0, y0, x1, y1 = die_box
    dx = max(1e-3, x1 - x0)
    dy = max(1e-3, y1 - y0)

    if ir_csv.exists():
        for ln in ir_csv.read_text(encoding="utf-8", errors="ignore").splitlines()[1:]:
            parts = ln.split(",")
            if len(parts) < 6:
                continue
            try:
                px = float(parts[3])
                py = float(parts[4])
                volt = float(parts[5])
            except ValueError:
                continue
            drop_mv = max(0.0, (1.8 - volt) * 1000.0)
            c = min(cols - 1, max(0, int((px - x0) / dx * cols)))
            r = min(rows - 1, max(0, int((py - y0) / dy * rows)))
            grid_vals[r, c] = max(grid_vals[r, c], drop_mv)
            grid_cnt[r, c] += 1

    # Fill empty border cells gently from nearest valid average so heatmap has no artificial holes
    valid = grid_vals[grid_cnt > 0]
    fallback = float(np.mean(valid)) if valid.size > 0 else avg_mv
    for r in range(rows):
        for c in range(cols):
            if grid_cnt[r, c] == 0:
                grid_vals[r, c] = fallback * 0.45

    return {
        "vddNominalV": 1.8,
        "totalPowerMw": total_mw,
        "internalPowerMw": internal_mw,
        "switchingPowerMw": switching_mw,
        "leakagePowerMw": leakage_mw,
        "worstIrDropMv": worst_mv,
        "avgIrDropMv": avg_mv,
        "irGrid": {
            "cols": cols,
            "rows": rows,
            "valuesMv": [round(float(v), 5) for v in grid_vals.flatten()],
        },
        "rawPowerReport": raw_pwr,
    }


# ---------------------------------------------------------------------------
# Pure Python + NumPy Binary glTF 2.0 (.glb) 3D Extruded Silicon Builder
# ---------------------------------------------------------------------------

def hex_to_rgba(hex_str: str, alpha: float = 1.0) -> list[float]:
    h = hex_str.lstrip("#")
    r, g, b = int(h[0:2], 16) / 255.0, int(h[2:4], 16) / 255.0, int(h[4:6], 16) / 255.0
    # Convert sRGB to linear for glTF PBR baseColorFactor
    def to_lin(c: float) -> float:
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return [round(to_lin(r), 4), round(to_lin(g), 4), round(to_lin(b), 4), alpha]


def build_boxes_mesh(
    boxes: np.ndarray,
    z0: float,
    z1: float,
    cx: float,
    cy: float,
    scale_xy: float,
    scale_z: float,
) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """
    Vectorized construction of N axis-aligned 3D boxes in glTF Y-up coordinates:
      X = (chip_x - cx) * scale_xy
      Y = chip_z * scale_z
      Z = -(chip_y - cy) * scale_xy
    Returns (positions float32 [N*24, 3], normals float32 [N*24, 3], indices uint32 [N*36]).
    """
    n = boxes.shape[0]
    x0 = (boxes[:, 0] - cx) * scale_xy
    x1 = (boxes[:, 2] - cx) * scale_xy
    # Because Z = -(y - cy), chip y0..y1 maps to glTF z_hi..z_lo
    z_max = -(boxes[:, 1] - cy) * scale_xy
    z_min = -(boxes[:, 3] - cy) * scale_xy
    y0 = np.full(n, z0 * scale_z, dtype=np.float32)
    y1 = np.full(n, z1 * scale_z, dtype=np.float32)

    # 6 faces * 4 vertices = 24 vertices per box (flat shaded crisp CAD edges!)
    pos = np.empty((n, 24, 3), dtype=np.float32)
    nrm = np.empty((n, 24, 3), dtype=np.float32)

    # +Y (top)
    pos[:, 0] = np.stack([x0, y1, z_max], axis=-1)
    pos[:, 1] = np.stack([x1, y1, z_max], axis=-1)
    pos[:, 2] = np.stack([x1, y1, z_min], axis=-1)
    pos[:, 3] = np.stack([x0, y1, z_min], axis=-1)
    nrm[:, 0:4] = (0.0, 1.0, 0.0)

    # -Y (bottom)
    pos[:, 4] = np.stack([x0, y0, z_min], axis=-1)
    pos[:, 5] = np.stack([x1, y0, z_min], axis=-1)
    pos[:, 6] = np.stack([x1, y0, z_max], axis=-1)
    pos[:, 7] = np.stack([x0, y0, z_max], axis=-1)
    nrm[:, 4:8] = (0.0, -1.0, 0.0)

    # +Z (front)
    pos[:, 8]  = np.stack([x0, y0, z_max], axis=-1)
    pos[:, 9]  = np.stack([x1, y0, z_max], axis=-1)
    pos[:, 10] = np.stack([x1, y1, z_max], axis=-1)
    pos[:, 11] = np.stack([x0, y1, z_max], axis=-1)
    nrm[:, 8:12] = (0.0, 0.0, 1.0)

    # -Z (back)
    pos[:, 12] = np.stack([x1, y0, z_min], axis=-1)
    pos[:, 13] = np.stack([x0, y0, z_min], axis=-1)
    pos[:, 14] = np.stack([x0, y1, z_min], axis=-1)
    pos[:, 15] = np.stack([x1, y1, z_min], axis=-1)
    nrm[:, 12:16] = (0.0, 0.0, -1.0)

    # +X (right)
    pos[:, 16] = np.stack([x1, y0, z_max], axis=-1)
    pos[:, 17] = np.stack([x1, y0, z_min], axis=-1)
    pos[:, 18] = np.stack([x1, y1, z_min], axis=-1)
    pos[:, 19] = np.stack([x1, y1, z_max], axis=-1)
    nrm[:, 16:20] = (1.0, 0.0, 0.0)

    # -X (left)
    pos[:, 20] = np.stack([x0, y0, z_min], axis=-1)
    pos[:, 21] = np.stack([x0, y0, z_max], axis=-1)
    pos[:, 22] = np.stack([x0, y1, z_max], axis=-1)
    pos[:, 23] = np.stack([x0, y1, z_min], axis=-1)
    nrm[:, 20:24] = (-1.0, 0.0, 0.0)

    face_idx = np.array([
        0, 1, 2, 0, 2, 3,
        4, 5, 6, 4, 6, 7,
        8, 9, 10, 8, 10, 11,
        12, 13, 14, 12, 14, 15,
        16, 17, 18, 16, 18, 19,
        20, 21, 22, 20, 22, 23,
    ], dtype=np.uint32)
    offsets = (np.arange(n, dtype=np.uint32) * 24)[:, None]
    indices = (offsets + face_idx[None, :]).reshape(-1)
    return pos.reshape(-1, 3), nrm.reshape(-1, 3), indices


def export_glb(
    out_path: Path,
    die_box: list[float],
    cells: list[dict[str, Any]],
    rects_by_layer: dict[str, list[list[float]]],
    max_boxes_per_layer: int,
) -> dict[str, float]:
    """Write a valid glTF 2.0 binary (.glb) with one named Node per SKY130 layer + substrate + standard cells."""
    x0, y0, x1, y1 = die_box
    cx = (x0 + x1) * 0.5
    cy = (y0 + y1) * 0.5
    span = max(x1 - x0, y1 - y0, 1.0)
    # Normalize die footprint to ~24 world units wide so Three.js camera & clipping behave identically across specimens
    scale_xy = 24.0 / span
    # Exaggerate Z modestly so the vertical metal stack reads sculpturally in 3D
    scale_z = max(scale_xy * 2.2, 0.45)

    bin_chunks: list[bytes] = []
    bin_offset = 0
    buffer_views: list[dict[str, Any]] = []
    accessors: list[dict[str, Any]] = []
    materials: list[dict[str, Any]] = []
    meshes: list[dict[str, Any]] = []
    nodes: list[dict[str, Any]] = []

    def append_bin(raw: bytes, target: int) -> int:
        nonlocal bin_offset
        pad = (4 - (len(raw) % 4)) % 4
        if pad:
            raw += b"\x00" * pad
        bv_idx = len(buffer_views)
        buffer_views.append({
            "buffer": 0,
            "byteOffset": bin_offset,
            "byteLength": len(raw),
            "target": target,
        })
        bin_chunks.append(raw)
        bin_offset += len(raw)
        return bv_idx

    def add_layer_node(
        node_name: str,
        boxes_list: list[list[float]],
        z0: float,
        z1: float,
        color_hex: str,
        metallic: float,
        roughness: float,
        alpha: float = 1.0,
    ) -> None:
        if not boxes_list:
            return
        arr = np.asarray(boxes_list, dtype=np.float32)[:, :4]
        if arr.shape[0] > max_boxes_per_layer:
            # Keep largest area rectangles first so visual silhouette stays crisp
            areas = (arr[:, 2] - arr[:, 0]) * (arr[:, 3] - arr[:, 1])
            keep = np.argpartition(areas, -max_boxes_per_layer)[-max_boxes_per_layer:]
            arr = arr[keep]

        pos, nrm, idx = build_boxes_mesh(arr, z0, z1, cx, cy, scale_xy, scale_z)

        pos_bv = append_bin(pos.tobytes(), 34962)
        nrm_bv = append_bin(nrm.tobytes(), 34962)
        idx_bv = append_bin(idx.tobytes(), 34963)

        pmin = [float(v) for v in pos.min(axis=0)]
        pmax = [float(v) for v in pos.max(axis=0)]

        pos_acc = len(accessors)
        accessors.append({
            "bufferView": pos_bv,
            "componentType": 5126,
            "count": int(pos.shape[0]),
            "type": "VEC3",
            "min": pmin,
            "max": pmax,
        })
        nrm_acc = len(accessors)
        accessors.append({
            "bufferView": nrm_bv,
            "componentType": 5126,
            "count": int(nrm.shape[0]),
            "type": "VEC3",
        })
        idx_acc = len(accessors)
        accessors.append({
            "bufferView": idx_bv,
            "componentType": 5125,
            "count": int(idx.shape[0]),
            "type": "SCALAR",
        })

        mat_idx = len(materials)
        mat: dict[str, Any] = {
            "name": f"mat_{node_name}",
            "pbrMetallicRoughness": {
                "baseColorFactor": hex_to_rgba(color_hex, alpha),
                "metallicFactor": metallic,
                "roughnessFactor": roughness,
            },
        }
        if alpha < 0.99:
            mat["alphaMode"] = "BLEND"
        materials.append(mat)

        mesh_idx = len(meshes)
        meshes.append({
            "name": f"mesh_{node_name}",
            "primitives": [{
                "attributes": {"POSITION": pos_acc, "NORMAL": nrm_acc},
                "indices": idx_acc,
                "material": mat_idx,
            }],
        })
        nodes.append({"name": node_name, "mesh": mesh_idx})

    # 1. Silicon substrate slab
    add_layer_node("layer_substrate", [[x0, y0, x1, y1]], -0.85, -0.02, "#131B2B", 0.15, 0.80)

    # 2. Standard-cell bounding volumes (subtle semi-matte blocks at device level)
    if cells:
        cell_boxes = [[c["x"], c["y"], c["x"] + c["w"], c["y"] + c["h"]] for c in cells]
        add_layer_node("layer_cells", cell_boxes, -0.01, 0.22, "#1E293B", 0.12, 0.75)

    # 3. Real SKY130 device, metal, and via layers
    for spec in SKY130_LAYERS:
        lid = spec["id"]
        rects = rects_by_layer.get(lid, [])
        if not rects:
            continue
        # Vias are tiny sub-pixel cubes at block scale; cap them tighter than long metal traces so GLB stays light
        layer_cap = min(max_boxes_per_layer, 800 if spec["kind"] == "via" else max_boxes_per_layer)
        arr_rects = rects
        if len(arr_rects) > layer_cap:
            a = np.asarray(arr_rects, dtype=np.float32)[:, :4]
            areas = (a[:, 2] - a[:, 0]) * (a[:, 3] - a[:, 1])
            keep = np.argpartition(areas, -layer_cap)[-layer_cap:]
            arr_rects = [arr_rects[int(i)] for i in keep]
        add_layer_node(
            f"layer_{lid}",
            arr_rects,
            spec["z"],
            spec["z"] + spec["h"],
            spec["color"],
            spec["metal"],
            spec["rough"],
        )

    bin_blob = b"".join(bin_chunks)
    gltf = {
        "asset": {"version": "2.0", "generator": "Layer by Layer SKY130 glTF Baker"},
        "scene": 0,
        "scenes": [{"name": "silicon_stack", "nodes": list(range(len(nodes)))}],
        "nodes": nodes,
        "meshes": meshes,
        "materials": materials,
        "accessors": accessors,
        "bufferViews": buffer_views,
        "buffers": [{"byteLength": len(bin_blob)}],
    }

    json_bytes = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
    json_pad = (4 - (len(json_bytes) % 4)) % 4
    if json_pad:
        json_bytes += b" " * json_pad

    total_len = 12 + 8 + len(json_bytes) + 8 + len(bin_blob)
    header = struct.pack("<III", 0x46546C67, 2, total_len)
    chunk0 = struct.pack("<II", len(json_bytes), 0x4E4F534A) + json_bytes
    chunk1 = struct.pack("<II", len(bin_blob), 0x004E4942) + bin_blob

    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_bytes(header + chunk0 + chunk1)
    return {"scaleXy": round(scale_xy, 5), "scaleZ": round(scale_z, 5), "sizeKb": round(total_len / 1024.0, 1)}


# ---------------------------------------------------------------------------
# Main Specimen Baker
# ---------------------------------------------------------------------------

def bake_specimen(
    specimen_id: str,
    macro_sizes: dict[str, tuple[float, float]],
    liberty_sample: dict[str, Any],
) -> dict[str, Any]:
    cfg = SPECIMEN_CATALOG[specimen_id]
    wdir = EDA_WORK / specimen_id
    res_dir = wdir / "results"
    rpt_dir = wdir / "reports"
    out_dir = PUBLIC_DATA / specimen_id
    out_dir.mkdir(parents=True, exist_ok=True)

    print(f"Baking specimen: {specimen_id} ({cfg['tier']}) ...")

    # 1. Final DEF + stage DEFs
    final_def = res_dir / "6_final.def"
    if not final_def.exists():
        final_def = rpt_dir / "6_final.def"
    parsed_def = parse_def(final_def, macro_sizes)

    # 2. Merge real GDSII poly / li1 / mcon polygons when enabled
    rects_by_layer: dict[str, list[list[float]]] = {k: list(v) for k, v in parsed_def["rectsByLayer"].items()}
    gds_file = res_dir / "6_final.gds"
    if cfg["includeGdsDeviceLayers"] and gds_file.exists():
        gds_targets = {(66, 20), (67, 20), (67, 44)}
        active_boxes = [(c["x"] - 0.1, c["y"] - 0.1, c["x"] + c["w"] + 0.1, c["y"] + c["h"] + 0.1) for c in parsed_def["cells"]]
        gds_rects = extract_gds_layer_rects(
            gds_file, gds_targets, active_cell_boxes=active_boxes, max_per_layer=cfg["maxRectsPerLayer2D"]
        )
        for spec in SKY130_LAYERS:
            if spec["gds"] in gds_rects and not rects_by_layer.get(spec["id"]):
                rects_by_layer[spec["id"]] = gds_rects[spec["gds"]]
            elif spec["gds"] in gds_rects and spec["id"] in ("poly", "li1", "mcon"):
                rects_by_layer[spec["id"]] = gds_rects[spec["gds"]] + rects_by_layer.get(spec["id"], [])

    # 3. SPEF Parasitics
    spef_data = parse_spef(res_dir / "6_final.spef")
    net_stats = spef_data["netStats"]
    for net in parsed_def["nets"]:
        st = net_stats.get(net["name"])
        if st:
            net["totalCapFf"] = st["totalCapFf"]
            net["totalResOhm"] = st["totalResOhm"]
            net["couplingCapFf"] = st["couplingCapFf"]

    # 4. Timing (SDC + OpenSTA reg2reg + fallback)
    sdc_lines, clk_name, clk_period = annotate_sdc(res_dir / "6_final.sdc")
    sta_summary, slack_hist = parse_sta_summary_and_hist(
        rpt_dir / "sta_summary.rpt", rpt_dir / "sta_endpoints.rpt"
    )
    setup_paths, raw_setup = parse_sta_paths(
        rpt_dir / "sta_setup_reg2reg.rpt", "setup", clk_period, parsed_def["cellCoords"], limit=8
    )
    if not setup_paths:
        setup_paths, raw_setup = parse_sta_paths(
            rpt_dir / "sta_setup_paths.rpt", "setup", clk_period, parsed_def["cellCoords"], limit=8
        )
    hold_paths, raw_hold = parse_sta_paths(
        rpt_dir / "sta_hold_reg2reg.rpt", "hold", clk_period, parsed_def["cellCoords"], limit=8
    )
    if not hold_paths:
        hold_paths, raw_hold = parse_sta_paths(
            rpt_dir / "sta_hold_paths.rpt", "hold", clk_period, parsed_def["cellCoords"], limit=8
        )

    timing_payload = {
        "specimenId": specimen_id,
        "clockName": clk_name,
        "clockPeriodNs": round(clk_period, 4),
        "corner": CORNER_NAME,
        "wnsSetupNs": round(sta_summary["wnsSetupNs"], 4),
        "tnsSetupNs": round(sta_summary["tnsSetupNs"], 4),
        "wnsHoldNs": round(sta_summary["wnsHoldNs"], 4),
        "tnsHoldNs": round(sta_summary["tnsHoldNs"], 4),
        "sdcLines": sdc_lines,
        "libertySample": liberty_sample,
        "rawReportSetup": raw_setup,
        "rawReportHold": raw_hold,
        "setupPaths": setup_paths,
        "holdPaths": hold_paths,
        "slackHistogram": slack_hist,
    }
    (out_dir / "timing.json").write_text(json.dumps(timing_payload), encoding="utf-8")

    # 5. Power & PDNSim IR drop
    power_payload = parse_power_and_ir(
        rpt_dir / "sta_power.rpt",
        rpt_dir / "ir_drop.rpt",
        rpt_dir / "vdd_ir_drop.csv",
        parsed_def["dieBox"],
    )
    power_payload["specimenId"] = specimen_id
    (out_dir / "power.json").write_text(json.dumps(power_payload), encoding="utf-8")

    # 6. Parasitics payload
    parasitics_payload = {
        "specimenId": specimen_id,
        "spefExcerpt": spef_data["spefExcerpt"],
        "totalNetsExtracted": spef_data["totalNetsExtracted"],
        "medianCapFf": spef_data["medianCapFf"],
        "maxCapFf": spef_data["maxCapFf"],
        "totalCouplingRatioPct": spef_data["totalCouplingRatioPct"],
        "featuredNets": spef_data["featuredNets"],
    }
    (out_dir / "parasitics.json").write_text(json.dumps(parasitics_payload), encoding="utf-8")

    # 7. Export 3D glTF binary (.glb) BEFORE trimming 2D arrays
    glb_path = PUBLIC_MODELS / f"{specimen_id}.glb"
    glb_info = export_glb(
        glb_path,
        parsed_def["dieBox"],
        parsed_def["cells"],
        rects_by_layer,
        max_boxes_per_layer=cfg["maxBoxesPerLayer3D"],
    )
    print(f"  -> Wrote 3D model {glb_path.name} ({glb_info['sizeKb']} KB)")

    # 8. Trim 2D rects cleanly if exceeding browser budget while keeping all signal wires prioritized
    trimmed_rects: dict[str, list[list[float]]] = {}
    layers_meta: list[dict[str, Any]] = []
    for spec in SKY130_LAYERS:
        lid = spec["id"]
        rects = rects_by_layer.get(lid, [])
        limit2d = cfg["maxRectsPerLayer2D"]
        if len(rects) > limit2d:
            # Prefer signal/clock nets (netId >= 0) first, then sample remaining evenly
            sig = [r for r in rects if r[4] >= 0]
            other = [r for r in rects if r[4] < 0]
            if len(sig) >= limit2d:
                step = max(1, len(sig) // limit2d)
                rects = sig[::step][:limit2d]
            else:
                rem = limit2d - len(sig)
                step = max(1, len(other) // max(1, rem))
                rects = sig + other[::step][:rem]
        trimmed_rects[lid] = rects
        if rects:
            layers_meta.append({
                "id": lid,
                "label": spec["label"],
                "gdsLayer": spec["gds"][0],
                "gdsDatatype": spec["gds"][1],
                "zBottomUm": spec["z"],
                "thicknessUm": spec["h"],
                "color": spec["color"],
                "kind": spec["kind"],
                "rectCount": len(rects),
            })

    # Compute cell category counts
    cells = parsed_def["cells"]
    seq_cnt = sum(1 for c in cells if c["category"] == "ff")
    clk_cnt = sum(1 for c in cells if c["category"] == "clock")
    comb_cnt = sum(1 for c in cells if c["category"] in ("comb", "buffer"))
    total_wires = sum(len(v) for k, v in trimmed_rects.items() if k.startswith("met"))
    clock_net_ids = {n["id"] for n in parsed_def["nets"] if n["isClock"]}
    clock_wires = sum(
        1 for k, v in trimmed_rects.items() if k.startswith("met") for r in v if r[4] in clock_net_ids
    )

    layout2d_payload = {
        "specimenId": specimen_id,
        "dieBox": parsed_def["dieBox"],
        "coreBox": parsed_def["coreBox"],
        "layers": layers_meta,
        "cells": cells,
        "pins": parsed_def["pins"],
        "nets": parsed_def["nets"],
        "rectsByLayer": trimmed_rects,
        "stageStats": {
            "floorplan": {
                "note": f"Die boundary ({parsed_def['dieBox'][2]:.1f} x {parsed_def['dieBox'][3]:.1f} um), core rows, I/O pins, and VDD/VSS power grid defined.",
                "cellCount": 0,
                "wireCount": sum(1 for n in parsed_def["nets"] if n["isPower"]),
            },
            "place": {
                "note": f"{len(cells)} standard cells legally snapped into SKY130 standard-cell rows before clock tree insertion.",
                "cellCount": max(0, len(cells) - clk_cnt),
                "wireCount": 0,
            },
            "cts": {
                "note": f"TritonCTS inserted {clk_cnt} clock buffers and routed the balanced clock distribution network.",
                "cellCount": len(cells),
                "clockBufferCount": clk_cnt,
                "clockWireCount": clock_wires,
            },
            "route": {
                "note": f"Detailed routing connected all {len(parsed_def['nets'])} nets across met1 through met5 ({parsed_def['totalWirelengthUm']:.0f} um total wirelength).",
                "cellCount": len(cells),
                "wireCount": total_wires,
            },
        },
    }
    (out_dir / "layout2d.json").write_text(json.dumps(layout2d_payload), encoding="utf-8")

    # 9. Stages payload (real file excerpts + histograms)
    def read_excerpt(path: Path, max_lines: int = 28) -> str:
        if not path.exists():
            return "// File not generated for this stage"
        lns = path.read_text(encoding="utf-8", errors="ignore").splitlines()
        return "\n".join(lns[:max_lines]) + ("\n..." if len(lns) > max_lines else "")

    cell_hist_counter = Counter(c["master"] for c in cells)
    cell_histogram = [
        {
            "master": m,
            "shortName": short_master(m),
            "category": classify_cell(m),
            "count": cnt,
        }
        for m, cnt in cell_hist_counter.most_common(12)
    ]

    metal_usage_list = [
        {
            "layer": lid,
            "segments": parsed_def["metalUsage"].get(lid, {}).get("segments", 0),
            "wirelengthUm": parsed_def["metalUsage"].get(lid, {}).get("wirelengthUm", 0.0),
        }
        for lid in ("li1", "met1", "met2", "met3", "met4", "met5")
        if parsed_def["metalUsage"].get(lid, {}).get("segments", 0) > 0
    ]

    # Antenna & DRC checks from logs
    ant_viol = 0
    if (rpt_dir / "antennas.rpt").exists():
        am = re.search(r"Found\s+(\d+)\s+pin\s+violations", (rpt_dir / "antennas.rpt").read_text(errors="ignore"))
        if am:
            ant_viol = int(am.group(1))
    drc_viol = 0
    if (rpt_dir / "5_route_drc.rpt").exists():
        dtxt = (rpt_dir / "5_route_drc.rpt").read_text(errors="ignore").strip()
        drc_viol = len([ln for ln in dtxt.splitlines() if ln.startswith("violation")])

    die_w = round(parsed_def["dieBox"][2] - parsed_def["dieBox"][0], 2)
    die_h = round(parsed_def["dieBox"][3] - parsed_def["dieBox"][1], 2)
    core_w = round(parsed_def["coreBox"][2] - parsed_def["coreBox"][0], 2)
    core_h = round(parsed_def["coreBox"][3] - parsed_def["coreBox"][1], 2)
    cell_area = sum(c["w"] * c["h"] for c in cells)
    util_pct = round(min(100.0, 100.0 * cell_area / max(1.0, core_w * core_h)), 1)

    gds_kb = round(gds_file.stat().st_size / 1024.0, 1) if gds_file.exists() else 0.0

    excerpts = {
        "rtl": {
            "stageId": "rtl",
            "title": "Specification & RTL",
            "inputFormat": "Architecture Spec",
            "outputFormat": "Verilog RTL (.v / .sv) + SDC Constraints (.sdc)",
            "toolUsed": "Human / RTL Editors & Simulators",
            "summaryMetrics": [
                {"label": "Top Module", "value": cfg["designName"]},
                {"label": "Target Clock", "value": f"{clk_period:.2f} ns ({1000.0 / clk_period:.0f} MHz)"},
                {"label": "I/O Pins", "value": str(len(parsed_def["pins"]))},
            ],
            "fileName": f"{cfg['designName']}.v",
            "fileExcerpt": read_excerpt(wdir / "rtl_source.v", 32),
            "notes": "Behavior is described at the Register-Transfer Level (registers and Boolean/arithmetic transfers per clock cycle) with zero physical coordinates.",
        },
        "synth": {
            "stageId": "synth",
            "title": "Logic Synthesis",
            "inputFormat": "Verilog RTL (.v) + Liberty (.lib) + SDC (.sdc)",
            "outputFormat": "Gate-Level Netlist (1_2_yosys.v)",
            "toolUsed": "Yosys + ABC",
            "summaryMetrics": [
                {"label": "Standard Cells", "value": str(len(cells))},
                {"label": "Flip-Flops", "value": str(seq_cnt)},
                {"label": "Library", "value": PDK_NAME},
            ],
            "fileName": "1_2_yosys.v",
            "fileExcerpt": read_excerpt(res_dir / "1_2_yosys.v", 30),
            "notes": "Translates behavioral Verilog into an interconnected graph of real SKY130 standard cells (flip-flops, adders, NAND/NOR/XOR gates).",
        },
        "floorplan": {
            "stageId": "floorplan",
            "title": "Floorplanning & Power Grid",
            "inputFormat": "Gate Netlist (.v) + Tech/Cell LEF (.lef) + PDN Config",
            "outputFormat": "Floorplanned DEF (2_floorplan.def)",
            "toolUsed": "OpenROAD (init_floorplan + pdngen)",
            "summaryMetrics": [
                {"label": "Die Area", "value": f"{die_w:.1f} x {die_h:.1f} um"},
                {"label": "Core Area", "value": f"{core_w:.1f} x {core_h:.1f} um"},
                {"label": "Utilization", "value": f"{util_pct:.1f}%"},
            ],
            "fileName": "2_floorplan.def",
            "fileExcerpt": read_excerpt(res_dir / "2_floorplan.def", 28),
            "notes": "Carves out the silicon die boundary, standard-cell rows, I/O pin locations, well-tap cells, and the VDD/VSS power-distribution mesh.",
        },
        "place": {
            "stageId": "place",
            "title": "Placement & Sizing",
            "inputFormat": "Floorplanned DEF + Liberty (.lib) + SDC",
            "outputFormat": "Placed DEF (3_place.def)",
            "toolUsed": "OpenROAD (RePlAce + OpenDP + Resizer)",
            "summaryMetrics": [
                {"label": "Placed Cells", "value": str(len(cells))},
                {"label": "Comb. Gates", "value": str(comb_cnt)},
                {"label": "Tap/Filler Cells", "value": str(parsed_def["fillerCount"])},
            ],
            "fileName": "3_place.def",
            "fileExcerpt": read_excerpt(res_dir / "3_place.def", 28),
            "notes": "Assigns exact (x, y) coordinates to every standard cell so connected cells sit close together while respecting legal row sites and early timing.",
        },
        "cts": {
            "stageId": "cts",
            "title": "Clock Tree Synthesis (CTS)",
            "inputFormat": "Placed DEF + Clock Constraints (.sdc)",
            "outputFormat": "CTS DEF (4_cts.def)",
            "toolUsed": "OpenROAD (TritonCTS)",
            "summaryMetrics": [
                {"label": "Clock Buffers", "value": str(clk_cnt)},
                {"label": "Clocked FFs", "value": str(seq_cnt)},
                {"label": "Top Path Skew", "value": f"{(setup_paths[0]['clockSkewNs'] if setup_paths else 0.0):+.4f} ns"},
            ],
            "fileName": "4_cts.def",
            "fileExcerpt": read_excerpt(res_dir / "4_cts.def", 28),
            "notes": "Builds a balanced buffer tree from the clock port to every flip-flop CLK pin to minimize clock arrival skew across the die.",
        },
        "route": {
            "stageId": "route",
            "title": "Global & Detailed Routing",
            "inputFormat": "CTS DEF + Tech LEF (metal tracks & DRC rules)",
            "outputFormat": "Routed DEF (5_route.def)",
            "toolUsed": "OpenROAD (FastRoute + TritonRoute)",
            "summaryMetrics": [
                {"label": "Routed Nets", "value": str(len(parsed_def["nets"]))},
                {"label": "Wirelength", "value": f"{parsed_def['totalWirelengthUm']:.0f} um"},
                {"label": "Router DRCs", "value": str(drc_viol)},
            ],
            "fileName": "5_route.def",
            "fileExcerpt": read_excerpt(res_dir / "5_route.def", 28),
            "notes": "Draws legal copper/aluminum wire segments and vertical vias across met1 through met5 connecting every pin without shorts or spacing violations.",
        },
        "extract": {
            "stageId": "extract",
            "title": "Parasitic Extraction",
            "inputFormat": "Routed DEF + Extraction Rules (rcx_patterns.rules)",
            "outputFormat": "SPEF RC Network (6_final.spef)",
            "toolUsed": "OpenROAD (OpenRCX)",
            "summaryMetrics": [
                {"label": "Extracted Nets", "value": str(spef_data["totalNetsExtracted"])},
                {"label": "Median Net Cap", "value": f"{spef_data['medianCapFf']:.2f} fF"},
                {"label": "Coupling Share", "value": f"{spef_data['totalCouplingRatioPct']:.1f}%"},
            ],
            "fileName": "6_final.spef",
            "fileExcerpt": spef_data["spefExcerpt"],
            "notes": "Converts physical metal shapes and neighbor wire proximities into an electrical network of resistances, ground capacitances, and coupling capacitances.",
        },
        "signoff": {
            "stageId": "signoff",
            "title": "Signoff Verification",
            "inputFormat": "Final Netlist + SPEF + SDC + Liberty + Merged GDSII",
            "outputFormat": "Timing, Power, IR-Drop, DRC, LVS & LEC Reports",
            "toolUsed": "OpenSTA + PDNSim + Yosys + KLayout/Magic",
            "summaryMetrics": [
                {"label": "Setup Worst Slack", "value": f"{sta_summary['wnsSetupNs']:+.3f} ns"},
                {"label": "Hold Worst Slack", "value": f"{sta_summary['wnsHoldNs']:+.3f} ns"},
                {"label": "Worst IR Drop", "value": f"{power_payload['worstIrDropMv']:.3f} mV"},
            ],
            "fileName": "sta_setup_reg2reg.rpt",
            "fileExcerpt": "\n".join(raw_setup.splitlines()[:28]),
            "notes": "Golden signoff engines verify that the physical chip meets timing, noise, power, reliability, physical foundry rules, and logical equivalence.",
        },
        "tapeout": {
            "stageId": "tapeout",
            "title": "Tapeout (GDSII Mask Release)",
            "inputFormat": "Signed-off DEF + Standard-Cell GDSII + Metal Fill",
            "outputFormat": "Merged Final GDSII (6_final.gds)",
            "toolUsed": "KLayout GDS Stream-out",
            "summaryMetrics": [
                {"label": "GDSII Size", "value": f"{gds_kb:.1f} KB"},
                {"label": "Active Layers", "value": str(len(layers_meta))},
                {"label": "Antenna Errors", "value": str(ant_viol)},
            ],
            "fileName": "6_final.gds (layer summary)",
            "fileExcerpt": "\n".join(
                f"Layer {m['gdsLayer']:>2}/{m['gdsDatatype']:<2}  {m['id']:<5}  z=[{m['zBottomUm']:.2f}, {m['zBottomUm']+m['thicknessUm']:.2f}] um   shapes={m['rectCount']}"
                for m in layers_meta
            ),
            "notes": "Streams out the final merged polygon database (GDSII/OASIS) sent to the semiconductor foundry to fabricate photolithography masks.",
        },
    }

    stages_payload = {
        "specimenId": specimen_id,
        "excerpts": excerpts,
        "cellHistogram": cell_histogram,
        "metalUsage": metal_usage_list,
    }
    (out_dir / "stages.json").write_text(json.dumps(stages_payload), encoding="utf-8")

    return {
        "id": specimen_id,
        "tier": cfg["tier"],
        "name": cfg["name"],
        "designName": cfg["designName"],
        "tagline": cfg["tagline"],
        "description": cfg["description"],
        "license": cfg["license"],
        "sourceLabel": cfg["sourceLabel"],
        "pdk": PDK_NAME,
        "orfsImage": ORFS_IMAGE,
        "metrics": {
            "cellCount": len(cells),
            "sequentialCount": seq_cnt,
            "combinationalCount": comb_cnt,
            "clockBufferCount": clk_cnt,
            "fillerTapCount": parsed_def["fillerCount"],
            "netCount": len(parsed_def["nets"]),
            "dieWidthUm": die_w,
            "dieHeightUm": die_h,
            "coreWidthUm": core_w,
            "coreHeightUm": core_h,
            "utilizationPct": util_pct,
            "clockName": clk_name,
            "clockPeriodNs": round(clk_period, 3),
            "wnsSetupNs": round(sta_summary["wnsSetupNs"], 4),
            "tnsSetupNs": round(sta_summary["tnsSetupNs"], 4),
            "wnsHoldNs": round(sta_summary["wnsHoldNs"], 4),
            "tnsHoldNs": round(sta_summary["tnsHoldNs"], 4),
            "totalPowerMw": power_payload["totalPowerMw"],
            "internalPowerMw": power_payload["internalPowerMw"],
            "switchingPowerMw": power_payload["switchingPowerMw"],
            "leakagePowerMw": power_payload["leakagePowerMw"],
            "irDropWorstMv": power_payload["worstIrDropMv"],
            "wirelengthUm": parsed_def["totalWirelengthUm"],
            "drcViolations": drc_viol,
            "antennaViolations": ant_viol,
        },
        "files": {
            "stages": f"/data/{specimen_id}/stages.json",
            "timing": f"/data/{specimen_id}/timing.json",
            "layout2d": f"/data/{specimen_id}/layout2d.json",
            "parasitics": f"/data/{specimen_id}/parasitics.json",
            "power": f"/data/{specimen_id}/power.json",
            "modelGlb": f"/models/{specimen_id}.glb",
        },
    }


def main() -> None:
    PUBLIC_DATA.mkdir(parents=True, exist_ok=True)
    PUBLIC_MODELS.mkdir(parents=True, exist_ok=True)

    targets = sys.argv[1:] if len(sys.argv) > 1 else ["micro_pipe", "gcd", "riscv32i"]
    available = [t for t in targets if (EDA_WORK / t / "results" / "6_final.def").exists() or (EDA_WORK / t / "reports" / "6_final.def").exists()]
    if not available:
        print("No completed specimens found in eda/work/. Run ./eda/scripts/run_orfs.sh first.")
        sys.exit(1)

    macro_sizes = parse_lef_macros(PDK_DIR / "sky130_fd_sc_hd_merged.lef")
    print(f"Loaded {len(macro_sizes)} SKY130 standard-cell footprints from LEF.")

    liberty_sample = parse_liberty_sample(PDK_DIR / "sky130_fd_sc_hd__tt_025C_1v80.lib")
    print(f"Extracted Liberty NLDM table for {liberty_sample['cellName']} ({len(liberty_sample['inputSlewsNs'])}x{len(liberty_sample['outputCapsPf'])}).")

    entries = []
    for sid in available:
        entries.append(bake_specimen(sid, macro_sizes, liberty_sample))

    manifest = {
        "generatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "pdk": PDK_NAME,
        "corner": CORNER_NAME,
        "orfsImage": ORFS_IMAGE,
        "specimens": entries,
    }
    (PUBLIC_DATA / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print(f"\nBaked {len(entries)} specimen(s) -> public/data/manifest.json")


if __name__ == "__main__":
    main()
