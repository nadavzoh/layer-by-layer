#!/usr/bin/env python3
"""
Bake the data behind the Floorplan & Power Grid topic into public/data/floorplan/design.json.

Everything is read from files that this course's runs of the flow wrote, or from
files that ship in the flow image. Nothing is simulated or re-run here.

  designs   For micro_pipe, gcd and riscv32i: the die and core boxes, rows, tap
            cells, and power grid from 2_floorplan.def; the pin positions from
            3_place.def (this flow places pins at the start of placement); the
            floorplan request from each design's config.mk; the numbers the
            floorplan log printed; and the "Design area ... utilization" line
            of every later step.
  layers    Routing layers from the technology LEF: direction, pitch, width,
            thickness, sheet resistance.
  recipe    The power grid recipe from the platform's pdn.tcl.
  files     Verbatim, line-numbered excerpts for the annotated file viewer.

Inputs:
  eda/work/<design>/{results,logs}           outputs of eda/scripts/run_orfs.sh
  eda/designs/micro_pipe/config.mk           this repository
  flow/designs/sky130hd/<design>/config.mk   read out of the flow image
  flow/platforms/sky130hd/{pdn.tcl,tapcell.tcl,lef/sky130_fd_sc_hd.tlef}   read out of the flow image
  public/data/manifest.json                  from bake_all.py

Run from the repository root:
  python3 eda/scripts/bake_floorplan.py
"""

from __future__ import annotations

import json
import re
import tempfile
from pathlib import Path

from bake_rtl import EDA, ORFS_IMAGE, PUBLIC_DATA, REPO_ROOT, WORK, docker, excerpt, find

OUT_PATH = PUBLIC_DATA / "floorplan" / "design.json"
FLOW = "/OpenROAD-flow-scripts/flow"
PLATFORM = f"{FLOW}/platforms/sky130hd"

# The steps of the flow that print a "Design area ... utilization" line, in order.
STEPS = [
    ("2_1_floorplan", "Floorplan"),
    ("2_3_floorplan_tapcell", "Tap cells"),
    ("3_3_place_gp", "Global placement"),
    ("3_4_place_resized", "Resizing"),
    ("4_1_cts", "Clock tree"),
    ("5_2_route", "Routing"),
]


def um(dbu: str | int, per_micron: float) -> float:
    return round(int(dbu) / per_micron, 3)


# --------------------------------------------------------------------------- #
# DEF
# --------------------------------------------------------------------------- #


def def_section(text: str, name: str) -> str:
    m = re.search(rf"^{name}\s+\d+\s*;(.*?)^END {name}", text, re.S | re.M)
    return m.group(1) if m else ""


def parse_floorplan_def(path: Path) -> dict:
    text = path.read_text()
    dbu = float(re.search(r"UNITS\s+DISTANCE\s+MICRONS\s+(\d+)", text).group(1))
    die = [um(v, dbu) for v in re.search(r"DIEAREA\s+\(\s*(-?\d+)\s+(-?\d+)\s*\)\s+\(\s*(-?\d+)\s+(-?\d+)\s*\)", text).groups()]

    rows = []
    for m in re.finditer(r"^ROW\s+\S+\s+(\S+)\s+(-?\d+)\s+(-?\d+)\s+(\S+)\s+DO\s+(\d+)\s+BY\s+1\s+STEP\s+(\d+)\s+0", text, re.M):
        site, x, y, orient, count, step = m.groups()
        rows.append({"x": um(x, dbu), "y": um(y, dbu), "sites": int(count), "orient": orient, "site": site, "stepUm": um(step, dbu)})
    assert rows and len({r["site"] for r in rows}) == 1 and len({r["sites"] for r in rows}) == 1 and len({r["x"] for r in rows}) == 1
    assert all(r["orient"] == ("N" if i % 2 == 0 else "FS") for i, r in enumerate(rows)), "rows are expected to alternate N and FS"

    tracks = []
    for m in re.finditer(r"^TRACKS\s+([XY])\s+(-?\d+)\s+DO\s+(\d+)\s+STEP\s+(\d+)\s+LAYER\s+(\S+)", text, re.M):
        axis, start, count, step, layer = m.groups()
        tracks.append({"layer": layer, "axis": axis, "startUm": um(start, dbu), "count": int(count), "stepUm": um(step, dbu)})

    via_layers = {}
    for m in re.finditer(r"^\s+-\s+(\S+)\s+\+ VIARULE.*?\+ LAYERS (\S+) (\S+) (\S+)", def_section(text, "VIAS"), re.M):
        via_layers[m.group(1)] = (m.group(2), m.group(4))

    components = def_section(text, "COMPONENTS")
    taps = [[um(x, dbu), um(y, dbu)] for x, y in re.findall(r"tapvpwrvgnd_1 \+ SOURCE DIST \+ FIXED \( (\d+) (\d+) \)", components)]
    component_count = int(re.search(r"^COMPONENTS\s+(\d+)", text, re.M).group(1))
    unplaced = len(re.findall(r"^\s+-\s+\S+\s+\S+\s*(?:\+ SOURCE TIMING \+ UNPLACED )?;", components, re.M))
    assert len(taps) + unplaced == component_count, (len(taps), unplaced, component_count)

    stripes, via_points = [], {}
    order = ["met1", "met2", "met3", "met4", "met5"]
    for entry in re.split(r"\n\s+- ", def_section(text, "SPECIALNETS"))[1:]:
        net = entry.split()[0]
        for m in re.finditer(r"(?:ROUTED|NEW) (\w+) (\d+) \+ SHAPE (\w+) \( (\d+) (\d+) \) (?:\( (\d+|\*) (\d+|\*) \)|(\S+))", entry):
            layer, width, shape, x1, y1, x2, y2, via = m.groups()
            if via:
                bottom, top = via_layers[via]
                key = (net, um(x1, dbu), um(y1, dbu))
                lo, hi = via_points.get(key, (bottom, top))
                via_points[key] = (min(lo, bottom, key=order.index), max(hi, top, key=order.index))
            elif shape != "DRCFILL":
                x2 = x1 if x2 == "*" else x2
                y2 = y1 if y2 == "*" else y2
                stripes.append({
                    "net": net, "layer": layer, "widthUm": um(width, dbu), "followPin": shape == "FOLLOWPIN",
                    "x1": um(x1, dbu), "y1": um(y1, dbu), "x2": um(x2, dbu), "y2": um(y2, dbu),
                })
    vias = [{"net": net, "x": x, "y": y, "from": lo, "to": hi} for (net, x, y), (lo, hi) in sorted(via_points.items())]
    assert {s["net"] for s in stripes} == {"VDD", "VSS"}

    first = rows[0]
    core = [first["x"], first["y"], round(first["x"] + first["sites"] * first["stepUm"], 3), round(rows[-1]["y"] + (rows[1]["y"] - rows[0]["y"]), 3)]
    return {
        "die": die, "core": core,
        "rowCount": len(rows), "sitesPerRow": first["sites"], "rowHeightUm": round(rows[1]["y"] - rows[0]["y"], 3),
        "taps": taps, "tracks": tracks, "stripes": stripes, "vias": vias, "unplacedCells": unplaced,
        "netCount": int(re.search(r"^NETS\s+(\d+)", text, re.M).group(1)),
    }


def parse_pins(path: Path) -> list[dict]:
    text = path.read_text()
    dbu = float(re.search(r"UNITS\s+DISTANCE\s+MICRONS\s+(\d+)", text).group(1))
    pins = []
    for entry in def_section(text, "PINS").split(";"):
        head = re.search(r"-\s+(\S+)\s+\+ NET \S+ \+ DIRECTION (\w+) \+ USE SIGNAL", entry)
        if not head:
            continue
        shape = re.search(r"\+ LAYER (\S+) \( (-?\d+) (-?\d+) \) \( (-?\d+) (-?\d+) \)\s+\+ (?:PLACED|FIXED) \( (-?\d+) (-?\d+) \)", entry)
        assert shape, f"pin {head.group(1)} is not placed in {path.name}"
        layer, x0, y0, x1, y1, px, py = shape.groups()
        pins.append({
            "name": head.group(1).replace("\\", ""), "direction": head.group(2).lower(), "layer": layer,
            "x": um(px, dbu), "y": um(py, dbu), "w": um(int(x1) - int(x0), dbu), "h": um(int(y1) - int(y0), dbu),
        })
    return pins


# --------------------------------------------------------------------------- #
# Logs and settings
# --------------------------------------------------------------------------- #


def log_number(log: str, code: str) -> float:
    return float(re.search(rf"\[INFO {code}\][^\n]*?([\d.]+)(?: um\^2)?\s*$", log, re.M).group(1))


def design_area(log_path: Path) -> tuple[float, float] | None:
    hits = re.findall(r"^Design area (\d+) um\^2 (\d+)% utilization\.", log_path.read_text(), re.M)
    return (float(hits[-1][0]), float(hits[-1][1])) if hits else None


def parse_request(config: str) -> dict:
    """What the design's config.mk asks the floorplan step for."""
    def setting(name: str) -> str | None:
        m = re.search(rf"^export {name}\s*:?=\s*(.+)$", config, re.M)
        return m.group(1).strip() if m else None

    util = setting("CORE_UTILIZATION")
    if util:
        return {"mode": "utilization", "utilizationPct": float(util)}
    return {"mode": "explicit", "dieArea": [float(v) for v in setting("DIE_AREA").split()], "coreArea": [float(v) for v in setting("CORE_AREA").split()]}


def bake_design(spec: dict, config: str) -> dict:
    base = WORK / spec["id"]
    plan = parse_floorplan_def(base / "results" / "2_floorplan.def")
    pins = parse_pins(base / "results" / "3_place.def")
    log = (base / "logs" / "2_1_floorplan.log").read_text()
    tap_log = (base / "logs" / "2_3_floorplan_tapcell.log").read_text()

    rows_line = re.search(r"\[INFO IFP-0001\] Added (\d+) rows of (\d+) site (\w+)\.", log)
    assert int(rows_line.group(1)) == plan["rowCount"] and int(rows_line.group(2)) == plan["sitesPerRow"]
    tap_count = int(re.search(r"\[INFO TAP-0005\] Inserted (\d+) tapcells\.", tap_log).group(1))
    assert tap_count == len(plan["taps"])
    core_area = log_number(log, "IFP-0102")
    width, height = plan["core"][2] - plan["core"][0], plan["core"][3] - plan["core"][1]
    assert abs(width * height - core_area) < 0.01, (width * height, core_area)

    steps = []
    for step_id, label in STEPS:
        hit = design_area(base / "logs" / f"{step_id}.log")
        assert hit, f"{spec['id']}: no design area in {step_id}.log"
        steps.append({"id": step_id, "label": label, "areaUm2": hit[0], "utilizationPct": hit[1]})

    def power_share(layer: str) -> float:
        area = sum(s["widthUm"] * (abs(s["x2"] - s["x1"]) + abs(s["y2"] - s["y1"])) for s in plan["stripes"] if s["layer"] == layer)
        return round(100 * area / core_area, 1)

    layers_used = sorted({s["layer"] for s in plan["stripes"]})
    return {
        "id": spec["id"],
        "name": spec["name"],
        "designName": spec["designName"],
        "request": parse_request(config),
        **plan,
        "pins": pins,
        "coreAreaUm2": core_area,
        "instanceAreaUm2": log_number(log, "IFP-0103"),
        "instances": int(log_number(log, "IFP-0105")),
        "effectiveUtilization": log_number(log, "IFP-0104"),
        "tapCount": tap_count,
        "steps": steps,
        "power": [
            {"layer": layer, "stripes": sum(1 for s in plan["stripes"] if s["layer"] == layer), "sharePct": power_share(layer)}
            for layer in layers_used
        ],
    }


# --------------------------------------------------------------------------- #
# Platform files
# --------------------------------------------------------------------------- #


def parse_tech_lef(text: str) -> tuple[dict, list[dict]]:
    site = re.search(r"^SITE unithd\n(.*?)^END unithd", text, re.S | re.M).group(1)
    w, h = re.search(r"SIZE ([\d.]+) BY ([\d.]+)", site).groups()
    layers = []
    for m in re.finditer(r"^LAYER (\w+)\n(.*?)^END \1", text, re.S | re.M):
        body = m.group(2)
        if "TYPE ROUTING" not in body:
            continue
        pitch = re.search(r"^\s+PITCH ([\d.]+)(?: ([\d.]+))?", body, re.M)
        direction = re.search(r"DIRECTION (\w+)", body).group(1)
        # li1 states an x pitch and a y pitch; the one across its preferred direction is the one that counts.
        pitch_um = float(pitch.group(2) if pitch.group(2) and direction == "HORIZONTAL" else pitch.group(1))
        layers.append({
            "name": m.group(1),
            "direction": direction.lower(),
            "pitchUm": pitch_um,
            "widthUm": float(re.search(r"^\s+WIDTH ([\d.]+)", body, re.M).group(1)),
            "thicknessUm": float(re.search(r"^\s+THICKNESS ([\d.]+)", body, re.M).group(1)),
            "ohmPerSquare": float(re.search(r"RESISTANCE RPERSQ ([\d.]+)", body).group(1)),
        })
    return {"name": "unithd", "widthUm": float(w), "heightUm": float(h)}, layers


def parse_pdn(text: str) -> list[dict]:
    grid = text.split("# macro grids")[0]
    out = []
    for m in re.finditer(r"^add_pdn_stripe -grid \{grid\} -layer \{(\w+)\} -width \{([\d.]+)\} -pitch \{([\d.]+)\} -offset \{([\d.]+)\}( -followpins)?", grid, re.M):
        out.append({"layer": m.group(1), "widthUm": float(m.group(2)), "pitchUm": float(m.group(3)), "offsetUm": float(m.group(4)), "followPins": bool(m.group(5))})
    assert len(out) == 3
    return out


# --------------------------------------------------------------------------- #
# Verbatim excerpts for the annotated file viewer
# --------------------------------------------------------------------------- #


def config_picks(l: list[str]) -> list[tuple[str, int, int]]:
    files = find(l, r"VERILOG_FILES")
    adder = find(l, r"^# Adders degrade")
    util = find(l, r"CORE_UTILIZATION")
    return [("cfg-name", 0, 1), ("cfg-inputs", files, files + 1), ("cfg-adders", adder, adder + 1), ("cfg-util", util, util), ("cfg-rest", util + 1, len(l) - 1)]


def explicit_picks(l: list[str]) -> list[tuple[str, int, int]]:
    die = find(l, r"DIE_AREA")
    density = find(l, r"PLACE_DENSITY")
    return [("cfx-name", 0, 2), ("cfx-inputs", 4, 5), ("cfx-area", die, die + 1), ("cfx-density", density, density)]


def log_picks(l: list[str]) -> list[tuple[str, int, int]]:
    cmd = find(l, r"^initialize_floorplan")
    snap = find(l, r"IFP-0028")
    rows = find(l, r"IFP-0001")
    die = find(l, r"IFP-0100")
    area = find(l, r"IFP-0102")
    count = find(l, r"IFP-0105")
    end = find(l, r"^Design area")
    return [
        ("log-command", cmd, cmd + 1), ("log-snap", snap, snap), ("log-rows", rows, rows), ("log-boxes", die, die + 1),
        ("log-area", area, count), ("log-end", end, end),
    ]


def def_picks(l: list[str]) -> list[tuple[str, int, int]]:
    die = find(l, r"^DIEAREA")
    row = find(l, r"^ROW ROW_0 ")
    met1 = find(l, r"^TRACKS X .* LAYER met1")
    comps = find(l, r"^COMPONENTS")
    cell = find(l, r"^\s+- \S+ sky130_fd_sc_hd__\w+ ;")
    pins = find(l, r"^PINS")
    clk = find(l, r"^\s+- clk \+ NET clk")
    special = find(l, r"^SPECIALNETS")
    rail = find(l, r"SHAPE FOLLOWPIN", special)
    via = find(l, r"via5_6", special)
    nets = find(l, r"^NETS")
    return [
        ("def-header", 0, die - 1), ("def-die", die, die), ("def-rows", row, row + 1), ("def-tracks", met1, met1 + 1),
        ("def-taps", comps, comps + 2), ("def-cells", cell, cell + 1), ("def-power-pin", pins, pins + 5), ("def-pin", clk, clk),
        ("def-straps", special, special + 4), ("def-rail", rail, rail), ("def-via", via, via), ("def-nets", nets, nets + 1),
    ]


def placed_pin_picks(l: list[str]) -> list[tuple[str, int, int]]:
    clk = find(l, r"^\s+- clk \+ NET clk")
    bit = find(l, r"^\s+- req_msg\[0\] \+ NET")
    return [("pin-clk", clk, clk + 3), ("pin-bit", bit, bit + 3)]


def pdn_picks(l: list[str]) -> list[tuple[str, int, int]]:
    domain = find(l, r"^set_voltage_domain")
    grid = find(l, r"^define_pdn_grid -name \{grid\}")
    rails = find(l, r"-layer \{met1\}")
    connect = find(l, r"^add_pdn_connect")
    macro = find(l, r"^# macro grids")
    return [("pdn-domain", domain, domain), ("pdn-grid", grid, grid), ("pdn-rails", rails, rails), ("pdn-straps", rails + 1, rails + 2), ("pdn-connect", connect, connect + 1), ("pdn-macro", macro - 1, macro + 1)]


def main() -> None:
    manifest = json.loads((PUBLIC_DATA / "manifest.json").read_text())
    with tempfile.TemporaryDirectory() as tmp:
        out = Path(tmp)
        out.chmod(0o777)
        docker(
            ORFS_IMAGE, [(out, "/out", "rw")],
            f"cp {PLATFORM}/pdn.tcl {PLATFORM}/tapcell.tcl {PLATFORM}/lef/sky130_fd_sc_hd.tlef /out/ && "
            f"cp {FLOW}/designs/sky130hd/gcd/config.mk /out/gcd.mk && cp {FLOW}/designs/sky130hd/riscv32i/config.mk /out/riscv32i.mk && chmod a+rw /out/*",
        )
        configs = {
            "micro_pipe": (EDA / "designs" / "micro_pipe" / "config.mk").read_text(),
            "gcd": (out / "gcd.mk").read_text(),
            "riscv32i": (out / "riscv32i.mk").read_text(),
        }
        site, layers = parse_tech_lef((out / "sky130_fd_sc_hd.tlef").read_text())
        recipe = parse_pdn((out / "pdn.tcl").read_text())
        tap_distance = float(re.search(r"-distance (\d+)", (out / "tapcell.tcl").read_text()).group(1))
        files = {
            "config": excerpt(out / "gcd.mk", "flow/designs/sky130hd/gcd/config.mk", config_picks),
            "configExplicit": excerpt(EDA / "designs" / "micro_pipe" / "config.mk", "eda/designs/micro_pipe/config.mk", explicit_picks),
            "log": excerpt(WORK / "gcd" / "logs" / "2_1_floorplan.log", "logs/sky130hd/gcd/base/2_1_floorplan.log", log_picks),
            "def": excerpt(WORK / "gcd" / "results" / "2_floorplan.def", "results/sky130hd/gcd/base/2_floorplan.def", def_picks),
            "placedPins": excerpt(WORK / "gcd" / "results" / "3_place.def", "results/sky130hd/gcd/base/3_place.def", placed_pin_picks),
            "pdn": excerpt(out / "pdn.tcl", "flow/platforms/sky130hd/pdn.tcl", pdn_picks),
        }
        for key in ("config", "pdn"):
            files[key]["name"] = files[key]["path"].split("/")[-1]

    designs = [bake_design(spec, configs[spec["id"]]) for spec in manifest["specimens"]]
    for d in designs:
        assert d["rowHeightUm"] == site["heightUm"]
        for s in d["stripes"]:
            rule = next(r for r in recipe if r["layer"] == s["layer"])
            assert abs(rule["widthUm"] - s["widthUm"]) < 1e-9, (d["id"], s)

    data = {"site": site, "layers": layers, "recipe": recipe, "tapDistanceUm": tap_distance, "designs": designs, "files": files}
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps(data, separators=(",", ":")) + "\n")

    print(f"wrote {OUT_PATH.relative_to(REPO_ROOT)} ({OUT_PATH.stat().st_size / 1024:.0f} kB)")
    print(f"  site {site}, tap distance {tap_distance}")
    for layer in layers:
        print(f"  layer {layer}")
    for r in recipe:
        print(f"  recipe {r}")
    for d in designs:
        print(f"  {d['id']:<10} request {d['request']}")
        print(f"             die {d['die']} core {d['core']} rows {d['rowCount']} x {d['sitesPerRow']} sites, taps {d['tapCount']}, pins {len(d['pins'])}, unplaced {d['unplacedCells']}")
        print(f"             core {d['coreAreaUm2']} um2, instances {d['instances']} = {d['instanceAreaUm2']} um2, utilization {d['effectiveUtilization']}")
        print(f"             stripes {len(d['stripes'])}, via points {len(d['vias'])}, power {d['power']}")
        print("             steps " + ", ".join(f"{s['label']} {s['utilizationPct']:.0f}%" for s in d["steps"]))
        print(f"             pin layers { {l: sum(1 for p in d['pins'] if p['layer'] == l) for l in sorted({p['layer'] for p in d['pins']})} }")
    for name, ex in files.items():
        print(f"  excerpt {name}: {ex['lineCount']} lines, {[seg['id'] for seg in ex['segments']]}")


if __name__ == "__main__":
    main()
