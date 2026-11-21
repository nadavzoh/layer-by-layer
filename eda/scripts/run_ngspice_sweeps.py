#!/usr/bin/env python3
"""
Run real ngspice transient simulations using SkyWater SKY130 metal RC parameters
(from OpenROAD-flow-scripts platforms/sky130hd/setRC.tcl) and bake compact
waveforms into public/data/physics/spice_sweeps.json.

Invoked inside Docker container built from eda/docker/Dockerfile.ngspice:
  docker run --rm -v "$(pwd):/repo" layer-by-layer-ngspice python3 /repo/eda/scripts/run_ngspice_sweeps.py
"""

from __future__ import annotations

import json
import math
import re
import subprocess
import tempfile
from pathlib import Path

REPO_ROOT = Path("/repo") if Path("/repo/eda").exists() else Path(__file__).resolve().parents[2]
OUT_PATH = REPO_ROOT / "public" / "data" / "physics" / "spice_sweeps.json"

VDD = 1.8

# Exact SKY130 per-micron RC constants from platforms/sky130hd/setRC.tcl
# (converted from OpenROAD kOhm/um -> Ohm/um and pF/um -> fF/um)
SKY130_METAL_RC = {
    "li1":  {"label": "Local Interconnect (li1)", "rOhmPerUm": 71.76,   "cFfPerUm": 0.1499, "minWidthUm": 0.17, "color": "#F59E0B"},
    "met1": {"label": "Metal 1 (met1)",           "rOhmPerUm": 1.20565, "cFfPerUm": 0.1724, "minWidthUm": 0.14, "color": "#38BDF8"},
    "met3": {"label": "Metal 3 (met3)",           "rOhmPerUm": 0.16628, "cFfPerUm": 0.2150, "minWidthUm": 0.30, "color": "#34D399"},
    "met5": {"label": "Metal 5 (met5)",           "rOhmPerUm": 0.01836, "cFfPerUm": 0.1541, "minWidthUm": 1.60, "color": "#FACC15"},
}


def get_ngspice_version() -> str:
    res = subprocess.run(["ngspice", "-v"], capture_output=True, text=True, check=False)
    text = (res.stdout + "\n" + res.stderr).strip()
    for ln in text.splitlines():
        if "ngspice" in ln.lower() and any(ch.isdigit() for ch in ln):
            return ln.strip()
    return "ngspice (batch)"


def run_ngspice_table(netlist: str, cols: list[str]) -> list[dict[str, float]]:
    """Run ngspice in batch mode and parse wrdata tabular output."""
    with tempfile.TemporaryDirectory() as td:
        cir = Path(td) / "sim.cir"
        dat = Path(td) / "out.dat"
        cir.write_text(netlist.replace("__OUTFILE__", str(dat)), encoding="utf-8")
        proc = subprocess.run(["ngspice", "-b", str(cir)], capture_output=True, text=True)
        if not dat.exists():
            raise RuntimeError(f"ngspice failed:\n{proc.stdout}\n{proc.stderr}")
        rows: list[dict[str, float]] = []
        for ln in dat.read_text(encoding="utf-8").splitlines():
            parts = ln.strip().split()
            if not parts:
                continue
            try:
                vals = [float(p) for p in parts]
            except ValueError:
                continue
            # wrdata writes pairs: time col1 time col2 ...
            row: dict[str, float] = {"t": vals[0]}
            for idx, name in enumerate(cols):
                val_pos = idx * 2 + 1
                if val_pos < len(vals):
                    row[name] = vals[val_pos]
            rows.append(row)
        return rows


def interp_crossing(times: list[float], volts: list[float], thresh: float, rising: bool = True) -> float | None:
    for i in range(1, len(times)):
        v0, v1 = volts[i - 1], volts[i]
        if rising and v0 <= thresh <= v1 and v1 > v0:
            frac = (thresh - v0) / (v1 - v0)
            return times[i - 1] + frac * (times[i] - times[i - 1])
        if (not rising) and v0 >= thresh >= v1 and v0 > v1:
            frac = (v0 - thresh) / (v0 - v1)
            return times[i - 1] + frac * (times[i] - times[i - 1])
    return None


def downsample_series(rows: list[dict[str, float]], keys: list[str], target_pts: int = 72) -> dict[str, list[float]]:
    if not rows:
        return {"tNs": [], **{k: [] for k in keys}}
    n = len(rows)
    if n <= target_pts:
        idxs = list(range(n))
    else:
        idxs = [int(round(i * (n - 1) / (target_pts - 1))) for i in range(target_pts)]
    out: dict[str, list[float]] = {"tNs": [round(rows[i]["t"] * 1e9, 4) for i in idxs]}
    for k in keys:
        out[k] = [round(rows[i].get(k, 0.0), 4) for i in idxs]
    return out


def simulate_rc_wire_sweep() -> dict:
    """Simulate 10-segment distributed SKY130 RC wire across metal layers and lengths."""
    lengths_um = [20, 50, 100, 200, 400]
    layers = ["li1", "met1", "met3", "met5"]
    r_drv = 240.0  # Typical SKY130 x2 buffer effective output resistance (Ohms)
    c_load_ff = 4.0  # Receiver gate pin capacitance (fF)
    n_seg = 10
    t_in_edge_ns = 0.10  # 100 ps input ramp starting at 0.05 ns

    cases: list[dict] = []
    sample_netlist = ""

    for layer_id in layers:
        spec = SKY130_METAL_RC[layer_id]
        for length_um in lengths_um:
            r_tot = spec["rOhmPerUm"] * length_um
            c_tot_ff = spec["cFfPerUm"] * length_um
            r_seg = r_tot / n_seg
            c_seg_f = (c_tot_ff * 1e-15) / n_seg

            # Estimate horizon cleanly so even long li1 wires reach >90% VDD
            elmore_ns = (r_drv * (c_tot_ff + c_load_ff) + r_tot * (0.5 * c_tot_ff + c_load_ff)) * 1e-6
            t_stop_ns = max(0.8, min(14.0, round(0.15 + elmore_ns * 4.2, 2)))
            t_step_ns = t_stop_ns / 160.0

            lines = [
                f"* SKY130 {layer_id} distributed 10-segment RC pi-wire ({length_um} um)",
                f"Vin in 0 PWL(0 0 0.05n 0 {0.05 + t_in_edge_ns:.4f}n {VDD})",
                f"Rdrv in n0 {r_drv:.3f}",
                f"C0 n0 0 {c_seg_f * 0.5:.4e}",
            ]
            for s in range(n_seg):
                lines.append(f"R{s+1} n{s} n{s+1} {r_seg:.4f}")
                cap_here = c_seg_f if s < n_seg - 1 else (c_seg_f * 0.5 + c_load_ff * 1e-15)
                lines.append(f"C{s+1} n{s+1} 0 {cap_here:.4e}")
            lines += [
                ".control",
                f"tran {t_step_ns:.5f}n {t_stop_ns:.4f}n",
                "set wr_vecnames",
                "option numdgt=6",
                f"wrdata __OUTFILE__ v(in) v(n0) v(n{n_seg})",
                ".endc",
                ".end",
            ]
            netlist = "\n".join(lines)
            if layer_id == "met1" and length_um == 200:
                sample_netlist = netlist.replace("__OUTFILE__", "rc_wire_met1_200um.dat")

            rows = run_ngspice_table(netlist, ["vIn", "vNear", "vFar"])
            times_ns = [r["t"] * 1e9 for r in rows]
            v_in = [r["vIn"] for r in rows]
            v_far = [r["vFar"] for r in rows]

            t50_in = interp_crossing(times_ns, v_in, 0.5 * VDD, True) or 0.10
            t50_far = interp_crossing(times_ns, v_far, 0.5 * VDD, True)
            t20_far = interp_crossing(times_ns, v_far, 0.2 * VDD, True)
            t80_far = interp_crossing(times_ns, v_far, 0.8 * VDD, True)

            tpd_ns = round((t50_far - t50_in), 4) if t50_far is not None else round(elmore_ns * 0.693, 4)
            slew_ns = round((t80_far - t20_far), 4) if (t20_far is not None and t80_far is not None) else round(elmore_ns * 1.4, 4)
            elmore_tpd_ns = round(0.693 * elmore_ns, 4)

            ds = downsample_series(rows, ["vIn", "vNear", "vFar"], target_pts=72)
            cases.append({
                "layer": layer_id,
                "lengthUm": length_um,
                "rWireOhm": round(r_tot, 2),
                "cWireFf": round(c_tot_ff, 2),
                "tpdSpiceNs": tpd_ns,
                "tpdElmoreNs": elmore_tpd_ns,
                "slewFarNs": slew_ns,
                "tStopNs": t_stop_ns,
                "tNs": ds["tNs"],
                "vNear": ds["vNear"],
                "vFar": ds["vFar"],
            })

    return {
        "vddV": VDD,
        "driverResOhm": r_drv,
        "loadCapFf": c_load_ff,
        "layers": SKY130_METAL_RC,
        "lengthsUm": lengths_um,
        "sampleNetlist": sample_netlist,
        "cases": cases,
    }


def simulate_crosstalk_sweep() -> dict:
    """Simulate real coupled 6-segment aggressor-victim SKY130 interconnect in ngspice."""
    coupling_ratios = [0.15, 0.30, 0.45, 0.60, 0.75]
    victim_drivers = [
        {"id": "weak",   "label": "Weak (1x driver)",   "rOhm": 1100.0},
        {"id": "medium", "label": "Medium (2x driver)", "rOhm": 420.0},
        {"id": "strong", "label": "Strong (4x driver)", "rOhm": 150.0},
    ]
    modes = ["glitch", "quiet", "opposite", "same"]

    # 450 um parallel SKY130 met2 bus (110 fF total capacitance, 550 Ohm wire resistance)
    r_wire = 550.0
    c_total_ff = 110.0
    r_agg = 85.0  # Strong fast-switching aggressor buffer
    c_load_ff = 5.0
    n_seg = 6
    t_stop_ns = 1.80
    t_step_ns = 0.008

    cases: list[dict] = []
    sample_netlist = ""

    for drv in victim_drivers:
        for ratio in coupling_ratios:
            c_cpl_ff = c_total_ff * ratio
            c_gnd_ff = c_total_ff * (1.0 - ratio)
            r_seg = r_wire / n_seg
            cg_seg = (c_gnd_ff * 1e-15) / n_seg
            cc_seg = (c_cpl_ff * 1e-15) / n_seg

            mode_results: dict[str, dict] = {}
            for mode in modes:
                if mode == "glitch":
                    v_vic_src = "Vvic vin_v 0 DC 0"
                    v_agg_src = f"Vagg vin_a 0 PWL(0 0 0.20n 0 0.28n {VDD})"
                elif mode == "quiet":
                    v_vic_src = f"Vvic vin_v 0 PWL(0 0 0.20n 0 0.30n {VDD})"
                    v_agg_src = "Vagg vin_a 0 DC 0"
                elif mode == "opposite":
                    v_vic_src = f"Vvic vin_v 0 PWL(0 0 0.20n 0 0.30n {VDD})"
                    v_agg_src = f"Vagg vin_a 0 PWL(0 {VDD} 0.21n {VDD} 0.29n 0)"
                else:  # same
                    v_vic_src = f"Vvic vin_v 0 PWL(0 0 0.20n 0 0.30n {VDD})"
                    v_agg_src = f"Vagg vin_a 0 PWL(0 0 0.21n 0 0.29n {VDD})"

                lines = [
                    f"* Coupled SKY130 aggressor-victim crosstalk ({mode}, Cc/Ctot={int(ratio*100)}%, Rvic={drv['rOhm']} Ohm)",
                    v_vic_src,
                    v_agg_src,
                    f"Rdrv_v vin_v v0 {drv['rOhm']:.1f}",
                    f"Rdrv_a vin_a a0 {r_agg:.1f}",
                ]
                for s in range(n_seg):
                    lines.append(f"Rv{s+1} v{s} v{s+1} {r_seg:.3f}")
                    lines.append(f"Ra{s+1} a{s} a{s+1} {r_seg:.3f}")
                    lines.append(f"Cgv{s+1} v{s+1} 0 {cg_seg:.4e}")
                    lines.append(f"Cga{s+1} a{s+1} 0 {cg_seg:.4e}")
                    lines.append(f"Cc{s+1} v{s+1} a{s+1} {cc_seg:.4e}")
                lines += [
                    f"Cload_v v{n_seg} 0 {c_load_ff * 1e-15:.4e}",
                    f"Cload_a a{n_seg} 0 {c_load_ff * 1e-15:.4e}",
                    ".control",
                    f"tran {t_step_ns:.4f}n {t_stop_ns:.4f}n",
                    "set wr_vecnames",
                    "option numdgt=6",
                    f"wrdata __OUTFILE__ v(a{n_seg}) v(v{n_seg})",
                    ".endc",
                    ".end",
                ]
                netlist = "\n".join(lines)
                if drv["id"] == "weak" and abs(ratio - 0.60) < 0.01 and mode == "glitch":
                    sample_netlist = netlist.replace("__OUTFILE__", "crosstalk_glitch.dat")

                rows = run_ngspice_table(netlist, ["vAgg", "vVic"])
                times_ns = [r["t"] * 1e9 for r in rows]
                v_vic = [r["vVic"] for r in rows]

                peak_mv = round(max(v_vic) * 1000.0, 1)
                t50 = interp_crossing(times_ns, v_vic, 0.5 * VDD, True)
                tpd_ps = round((t50 - 0.25) * 1000.0, 1) if t50 is not None else 0.0
                ds = downsample_series(rows, ["vAgg", "vVic"], target_pts=72)

                mode_results[mode] = {
                    "peakMv": peak_mv,
                    "tpdPs": tpd_ps,
                    "tNs": ds["tNs"],
                    "vAgg": ds["vAgg"],
                    "vVic": ds["vVic"],
                }

            quiet_tpd = mode_results["quiet"]["tpdPs"]
            cases.append({
                "driverId": drv["id"],
                "couplingRatio": ratio,
                "cCouplingFf": round(c_cpl_ff, 2),
                "cGroundFf": round(c_gnd_ff, 2),
                "glitchPeakMv": mode_results["glitch"]["peakMv"],
                "quietTpdPs": quiet_tpd,
                "oppositeDeltaPs": round(mode_results["opposite"]["tpdPs"] - quiet_tpd, 1),
                "sameDeltaPs": round(mode_results["same"]["tpdPs"] - quiet_tpd, 1),
                "waveforms": mode_results,
            })

    return {
        "vddV": VDD,
        "wireLengthUm": 450,
        "totalCapFf": c_total_ff,
        "wireResOhm": r_wire,
        "couplingRatios": coupling_ratios,
        "victimDrivers": victim_drivers,
        "sampleNetlist": sample_netlist,
        "cases": cases,
    }


def main() -> None:
    ver = get_ngspice_version()
    print(f"Running real SPICE sweeps with: {ver}")
    rc_wire = simulate_rc_wire_sweep()
    print(f"  -> Completed {len(rc_wire['cases'])} distributed RC wire simulations")
    xtalk = simulate_crosstalk_sweep()
    print(f"  -> Completed {len(xtalk['cases']) * 4} coupled aggressor-victim crosstalk simulations")

    payload = {
        "simulator": ver,
        "pdkReference": "SkyWater SKY130 (sky130hd setRC.tcl metal RC constants, VDD=1.8V)",
        "rcWire": rc_wire,
        "crosstalk": xtalk,
    }
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps(payload), encoding="utf-8")
    print(f"Wrote {OUT_PATH} ({OUT_PATH.stat().st_size / 1024:.1f} KB)")


if __name__ == "__main__":
    main()
