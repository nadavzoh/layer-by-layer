#!/usr/bin/env python3
"""
Run real ngspice DC and transient simulations of SkyWater SKY130 1.8 V
transistors (sky130_fd_pr__nfet_01v8 / sky130_fd_pr__pfet_01v8_hvt, typical corner),
the same two devices used inside sky130_fd_sc_hd__inv_1,
and bake compact device curves into public/data/physics/mosfet_sweeps.json.

Model source (Apache-2.0), cloned into the gitignored eda/work/pdk folder:
  git clone --depth 1 https://github.com/google/skywater-pdk-libs-sky130_fd_pr \
      eda/work/pdk/sky130_fd_pr

Invoked inside the Docker image built from eda/docker/Dockerfile.ngspice:
  docker run --rm -v "$(pwd):/repo" layer-by-layer-ngspice \
      python3 /repo/eda/scripts/run_mosfet_sweeps.py
"""

from __future__ import annotations

import json
import math
import os
import subprocess
import tempfile
from pathlib import Path

REPO_ROOT = Path("/repo") if Path("/repo/eda").exists() else Path(__file__).resolve().parents[2]
MODEL_LIB = REPO_ROOT / "eda" / "work" / "pdk" / "sky130_fd_pr" / "models" / "sky130.lib.spice"
OUT_PATH = REPO_ROOT / "public" / "data" / "physics" / "mosfet_sweeps.json"

VDD = 1.8
L_UM = 0.15          # SKY130 minimum drawn gate length
W_REF_UM = 1.0       # Reference width for per-micron device curves
INV_WN_UM = 0.65     # sky130_fd_sc_hd__inv_1 pull-down width
INV_WP_UM = 1.0      # sky130_fd_sc_hd__inv_1 pull-up width
GRID_STEP = 0.05     # Bias grid resolution for the interactive lesson


def ngspice_version() -> str:
    res = subprocess.run(["ngspice", "-v"], capture_output=True, text=True, check=False)
    for ln in (res.stdout + "\n" + res.stderr).splitlines():
        if "ngspice" in ln.lower() and any(ch.isdigit() for ch in ln):
            return ln.strip().strip("*").strip()
    return "ngspice (batch)"


def run_deck(deck: str, outputs: list[str]) -> dict[str, list[list[float]]]:
    """Run one ngspice batch deck. Returns numeric rows for each wrdata output."""
    with tempfile.TemporaryDirectory() as td:
        tdp = Path(td)
        (tdp / ".spiceinit").write_text("set ngbehavior=hsa\nset skywaterpdk\n", encoding="utf-8")
        cir = tdp / "sim.cir"
        cir.write_text(deck.replace("__DIR__", td), encoding="utf-8")
        env = dict(os.environ, HOME=td)
        proc = subprocess.run(
            ["ngspice", "-b", str(cir)], capture_output=True, text=True, cwd=td, env=env
        )
        result: dict[str, list[list[float]]] = {}
        for name in outputs:
            path = tdp / name
            if not path.exists():
                raise RuntimeError(f"ngspice produced no {name}:\n{proc.stdout[-3000:]}\n{proc.stderr[-3000:]}")
            rows: list[list[float]] = []
            for ln in path.read_text(encoding="utf-8").splitlines():
                parts = ln.split()
                if not parts:
                    continue
                try:
                    rows.append([float(p) for p in parts])
                except ValueError:
                    continue
            result[name] = rows
        return result


def crossing(xs: list[float], ys: list[float], level: float) -> float | None:
    """First x where y crosses level (linear interpolation, either direction)."""
    for i in range(1, len(xs)):
        y0, y1 = ys[i - 1], ys[i]
        if (y0 - level) * (y1 - level) <= 0 and y0 != y1:
            return xs[i - 1] + (level - y0) / (y1 - y0) * (xs[i] - xs[i - 1])
    return None


def sig(value: float, digits: int = 4) -> float:
    if value == 0 or not math.isfinite(value):
        return 0.0
    return float(f"{value:.{digits}g}")


def simulate_nfet() -> dict:
    n_pts = int(round(VDD / GRID_STEP)) + 1
    deck = f"""* SKY130 nfet_01v8 bias grid (W={W_REF_UM}um L={L_UM}um, tt corner)
.lib "{MODEL_LIB}" tt
XM1 d g 0 0 sky130_fd_pr__nfet_01v8 w={W_REF_UM} l={L_UM}
Vd d 0 {VDD}
Vg g 0 {VDD}
.control
dc Vd 0 {VDD} {GRID_STEP} Vg 0 {VDD} {GRID_STEP}
wrdata __DIR__/grid.dat i(Vd)
alter Vd dc = {VDD}
dc Vg 0 {VDD} 0.01
wrdata __DIR__/xfer_sat.dat i(Vd)
alter Vd dc = 0.05
dc Vg 0 {VDD} 0.01
wrdata __DIR__/xfer_lin.dat i(Vd)
.endc
.end
"""
    out = run_deck(deck, ["grid.dat", "xfer_sat.dat", "xfer_lin.dat"])

    grid_rows = out["grid.dat"]
    if len(grid_rows) != n_pts * n_pts:
        raise RuntimeError(f"Unexpected nfet grid size {len(grid_rows)} (wanted {n_pts * n_pts})")
    # Outer sweep is Vg, inner sweep is Vd. Current flows out of the supply, so negate.
    id_ua: list[list[float]] = []
    for gi in range(n_pts):
        chunk = grid_rows[gi * n_pts:(gi + 1) * n_pts]
        id_ua.append([sig(max(0.0, -row[1]) * 1e6) for row in chunk])
    axis = [round(i * GRID_STEP, 4) for i in range(n_pts)]

    vg_sat = [row[0] for row in out["xfer_sat.dat"]]
    id_sat = [max(1e-15, -row[1]) for row in out["xfer_sat.dat"]]
    vg_lin = [row[0] for row in out["xfer_lin.dat"]]
    id_lin = [max(1e-15, -row[1]) for row in out["xfer_lin.dat"]]

    # Constant-current threshold: Id = 100 nA * (W / L) at Vds = 0.05 V
    icrit = 100e-9 * (W_REF_UM / L_UM)
    vth = crossing(vg_lin, id_lin, icrit)

    # Subthreshold swing: gate volts needed for a 10x change in current (Vds = VDD)
    log_sat = [math.log10(v) for v in id_sat]
    v_lo = crossing(vg_sat, log_sat, -9.0)
    v_hi = crossing(vg_sat, log_sat, -8.0)
    swing_mv = (v_hi - v_lo) * 1000.0 if (v_lo is not None and v_hi is not None) else None

    ion = id_sat[-1]
    ioff = id_sat[0]

    return {
        "device": "sky130_fd_pr__nfet_01v8",
        "widthUm": W_REF_UM,
        "lengthUm": L_UM,
        "gridStepV": GRID_STEP,
        "vgsAxisV": axis,
        "vdsAxisV": axis,
        "idGridUa": id_ua,
        "transfer": {
            "vgsV": [round(v, 3) for v in vg_sat[::2]],
            "idSatA": [sig(v, 4) for v in id_sat[::2]],
            "idLinA": [sig(v, 4) for v in id_lin[::2]],
            "vdsSatV": VDD,
            "vdsLinV": 0.05,
        },
        "metrics": {
            "vthV": round(vth, 3) if vth is not None else None,
            "vthMethod": "Constant current, Id = 100 nA x (W/L) at Vds = 0.05 V",
            "ionUa": sig(ion * 1e6),
            "ioffPa": sig(ioff * 1e12),
            "onOffRatio": sig(ion / ioff, 3),
            "subthresholdSwingMvPerDecade": round(swing_mv, 1) if swing_mv is not None else None,
        },
        "sampleNetlist": deck.replace(str(MODEL_LIB), "sky130_fd_pr/models/sky130.lib.spice").replace("__DIR__/", ""),
    }


def simulate_pfet() -> dict:
    deck = f"""* SKY130 pfet_01v8_hvt output family (W={W_REF_UM}um L={L_UM}um, tt corner)
.lib "{MODEL_LIB}" tt
XM1 d g s s sky130_fd_pr__pfet_01v8_hvt w={W_REF_UM} l={L_UM}
Vs s 0 {VDD}
Vsd s d {VDD}
Vsg s g {VDD}
.control
dc Vsd 0 {VDD} {GRID_STEP}
wrdata __DIR__/out.dat i(Vsd)
alter Vsd dc = {VDD}
dc Vsg 0 {VDD} 0.01
wrdata __DIR__/xfer.dat i(Vsd)
.endc
.end
"""
    out = run_deck(deck, ["out.dat", "xfer.dat"])
    vsd = [round(row[0], 4) for row in out["out.dat"]]
    isd_ua = [sig(abs(row[1]) * 1e6) for row in out["out.dat"]]
    vsg = [row[0] for row in out["xfer.dat"]]
    isd = [max(1e-15, abs(row[1])) for row in out["xfer.dat"]]
    return {
        "device": "sky130_fd_pr__pfet_01v8_hvt",
        "widthUm": W_REF_UM,
        "lengthUm": L_UM,
        "vsdV": vsd,
        "idAtFullGateUa": isd_ua,
        "metrics": {
            "ionUa": sig(isd[-1] * 1e6),
            "ioffPa": sig(isd[0] * 1e12),
        },
    }


def simulate_inverter() -> dict:
    dc_deck = f"""* CMOS inverter DC transfer, exact sky130_fd_sc_hd__inv_1 transistors
.lib "{MODEL_LIB}" tt
XMN out in 0 0 sky130_fd_pr__nfet_01v8 w={INV_WN_UM} l={L_UM}
XMP out in vdd vdd sky130_fd_pr__pfet_01v8_hvt w={INV_WP_UM} l={L_UM}
Vdd vdd 0 {VDD}
Vin in 0 0
.control
dc Vin 0 {VDD} 0.01
wrdata __DIR__/vtc.dat v(out) i(Vdd)
.endc
.end
"""
    out = run_deck(dc_deck, ["vtc.dat"])
    rows = out["vtc.dat"]
    vin = [row[0] for row in rows]
    vout = [row[1] for row in rows]
    isupply = [abs(row[3]) for row in rows]

    diff = [vo - vi for vi, vo in zip(vin, vout)]
    vm = crossing(vin, diff, 0.0)

    gains = [0.0]
    for i in range(1, len(vin) - 1):
        gains.append((vout[i + 1] - vout[i - 1]) / (vin[i + 1] - vin[i - 1]))
    gains.append(0.0)
    peak_gain = min(gains)
    vil = None
    vih = None
    for i in range(1, len(gains)):
        if vil is None and gains[i] <= -1.0:
            vil = vin[i]
        if vil is not None and vih is None and gains[i] > -1.0 and vin[i] > (vm or 0.9):
            vih = vin[i]
    ipk = max(isupply)
    v_ipk = vin[isupply.index(ipk)]

    c_load_ff = 5.0
    tran_deck = f"""* CMOS inverter switching into a {c_load_ff} fF load
.lib "{MODEL_LIB}" tt
XMN out in 0 0 sky130_fd_pr__nfet_01v8 w={INV_WN_UM} l={L_UM}
XMP out in vdd vdd sky130_fd_pr__pfet_01v8_hvt w={INV_WP_UM} l={L_UM}
Vdd vdd 0 {VDD}
Vin in 0 PULSE(0 {VDD} 0.1n 0.04n 0.04n 0.56n 1.2n)
Cl out 0 {c_load_ff}f
.control
tran 0.002n 1.3n
wrdata __DIR__/tran.dat v(in) v(out)
.endc
.end
"""
    tr = run_deck(tran_deck, ["tran.dat"])["tran.dat"]
    t_ns = [row[0] * 1e9 for row in tr]
    v_in = [row[1] for row in tr]
    v_out = [row[3] for row in tr]

    half = VDD / 2
    split = next(i for i, t in enumerate(t_ns) if t >= 0.45)
    t_in_rise = crossing(t_ns[:split], v_in[:split], half)
    t_out_fall = crossing(t_ns[:split], v_out[:split], half)
    t_in_fall = crossing(t_ns[split:], v_in[split:], half)
    t_out_rise = crossing(t_ns[split:], v_out[split:], half)
    tphl = (t_out_fall - t_in_rise) * 1000 if (t_in_rise is not None and t_out_fall is not None) else None
    tplh = (t_out_rise - t_in_fall) * 1000 if (t_in_fall is not None and t_out_rise is not None) else None

    stride = max(1, len(t_ns) // 220)
    return {
        "cell": "sky130_fd_sc_hd__inv_1",
        "nfetWidthUm": INV_WN_UM,
        "pfetWidthUm": INV_WP_UM,
        "lengthUm": L_UM,
        "vddV": VDD,
        "vtc": {
            "vinV": [round(v, 3) for v in vin[::2]],
            "voutV": [round(v, 4) for v in vout[::2]],
            "supplyUa": [sig(v * 1e6) for v in isupply[::2]],
        },
        "metrics": {
            "switchingThresholdV": round(vm, 3) if vm is not None else None,
            "peakGain": round(peak_gain, 1),
            "vilV": round(vil, 3) if vil is not None else None,
            "vihV": round(vih, 3) if vih is not None else None,
            "peakCrowbarUa": sig(ipk * 1e6),
            "peakCrowbarAtVinV": round(v_ipk, 3),
            "staticLowPa": sig(isupply[0] * 1e12),
            "staticHighPa": sig(isupply[-1] * 1e12),
        },
        "transient": {
            "loadCapFf": c_load_ff,
            "tNs": [round(v, 4) for v in t_ns[::stride]],
            "vIn": [round(v, 4) for v in v_in[::stride]],
            "vOut": [round(v, 4) for v in v_out[::stride]],
            "tphlPs": round(tphl, 1) if tphl is not None else None,
            "tplhPs": round(tplh, 1) if tplh is not None else None,
        },
        "sampleNetlist": dc_deck.replace(str(MODEL_LIB), "sky130_fd_pr/models/sky130.lib.spice").replace("__DIR__/", ""),
    }


def main() -> None:
    if not MODEL_LIB.exists():
        raise SystemExit(f"Missing SKY130 device models at {MODEL_LIB}. See the header of this script.")
    data = {
        "simulator": ngspice_version(),
        "pdkReference": "SkyWater SKY130 sky130_fd_pr device models (BSIM4), typical corner tt, 27 C",
        "vddV": VDD,
        "nfet": simulate_nfet(),
        "pfet": simulate_pfet(),
        "inverter": simulate_inverter(),
    }
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps(data, separators=(",", ":")), encoding="utf-8")
    n = data["nfet"]["metrics"]
    inv = data["inverter"]
    print(f"Wrote {OUT_PATH} ({OUT_PATH.stat().st_size} bytes)")
    print(f"  nfet: Vth={n['vthV']} V, Ion={n['ionUa']} uA/um, Ioff={n['ioffPa']} pA/um, "
          f"swing={n['subthresholdSwingMvPerDecade']} mV/dec")
    print(f"  pfet: Ion={data['pfet']['metrics']['ionUa']} uA/um")
    print(f"  inverter: Vm={inv['metrics']['switchingThresholdV']} V, gain={inv['metrics']['peakGain']}, "
          f"tpHL={inv['transient']['tphlPs']} ps, tpLH={inv['transient']['tplhPs']} ps")


if __name__ == "__main__":
    main()
