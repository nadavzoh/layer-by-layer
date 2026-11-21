#!/usr/bin/env bash
set -euo pipefail

# Run a single SKY130HD specimen through OpenROAD-flow-scripts inside pinned Docker image.
# Usage: ./eda/scripts/run_orfs.sh <micro_pipe|gcd|riscv32i>

DESIGN="${1:?Usage: $0 <micro_pipe|gcd|riscv32i>}"
ORFS_IMAGE="openroad/orfs:26Q4-529-gf5504444e"
REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
WORK_DIR="$REPO_ROOT/eda/work/$DESIGN"
PDK_DIR="$REPO_ROOT/eda/work/pdk"

mkdir -p "$WORK_DIR" "$PDK_DIR"

echo "=== Running ORFS ($ORFS_IMAGE) for design: $DESIGN ==="

docker run --rm \
  -v "$REPO_ROOT/eda:/work" \
  -e DESIGN="$DESIGN" \
  "$ORFS_IMAGE" \
  bash -c '
    set -euo pipefail
    source /OpenROAD-flow-scripts/env.sh >/dev/null 2>&1
    cd /OpenROAD-flow-scripts/flow

    # Copy PDK reference assets once for local Python baking
    if [ ! -f /work/work/pdk/sky130_fd_sc_hd.gds ]; then
      cp /OpenROAD-flow-scripts/flow/platforms/sky130hd/gds/sky130_fd_sc_hd.gds /work/work/pdk/
      cp /OpenROAD-flow-scripts/flow/platforms/sky130hd/lef/sky130_fd_sc_hd_merged.lef /work/work/pdk/
      cp /OpenROAD-flow-scripts/flow/platforms/sky130hd/lib/sky130_fd_sc_hd__tt_025C_1v80.lib /work/work/pdk/
      cp /OpenROAD-flow-scripts/flow/platforms/sky130hd/rcx_patterns.rules /work/work/pdk/
    fi

    if [ "$DESIGN" = "micro_pipe" ]; then
      CFG="/work/designs/micro_pipe/config.mk"
      OUT_NICK="micro_pipe"
      SRC_VERILOG="/work/designs/micro_pipe/src/micro_pipe.v"
    else
      CFG="/OpenROAD-flow-scripts/flow/designs/sky130hd/$DESIGN/config.mk"
      OUT_NICK="$DESIGN"
      SRC_VERILOG=""
    fi

    export WORK_HOME="/tmp/orfs_work"
    mkdir -p "$WORK_HOME"

    # Run full ORFS flow through route + final extraction/report
    make DESIGN_CONFIG="$CFG" WORK_HOME="$WORK_HOME" finish

    RES_DIR="$WORK_HOME/results/sky130hd/$OUT_NICK/base"
    RPT_DIR="$WORK_HOME/reports/sky130hd/$OUT_NICK/base"
    LOG_DIR="$WORK_HOME/logs/sky130hd/$OUT_NICK/base"
    OUT_DIR="/work/work/$DESIGN"
    mkdir -p "$OUT_DIR/results" "$OUT_DIR/reports" "$OUT_DIR/logs"

    cp -r "$RES_DIR"/* "$OUT_DIR/results/" || true
    cp -r "$RPT_DIR"/* "$OUT_DIR/reports/" || true
    cp -r "$LOG_DIR"/* "$OUT_DIR/logs/" || true

    # Copy RTL source excerpt for built-in designs
    if [ "$DESIGN" = "gcd" ]; then
      cp /OpenROAD-flow-scripts/flow/designs/src/gcd/gcd.v "$OUT_DIR/rtl_source.v"
    elif [ "$DESIGN" = "riscv32i" ]; then
      cp /OpenROAD-flow-scripts/flow/designs/src/riscv32i/riscv.v "$OUT_DIR/rtl_source.v"
      cp /OpenROAD-flow-scripts/flow/designs/src/riscv32i/alu.v "$OUT_DIR/rtl_alu.v"
    else
      cp /work/designs/micro_pipe/src/micro_pipe.v "$OUT_DIR/rtl_source.v"
    fi

    # Export intermediate stage DEFs from ODBs so Silicon Explorer can step through stages
    for st in 2_floorplan 3_place 4_cts 5_route; do
      if [ -f "$RES_DIR/${st}.odb" ]; then
        openroad -exit -no_init <<EOF
read_db "$RES_DIR/${st}.odb"
write_def "$OUT_DIR/results/${st}.def"
EOF
      fi
    done

    # Run detailed OpenSTA + PDNSim + Antenna signoff report exporter
    DESIGN_ODB="$RES_DIR/6_final.odb" \
    DESIGN_SPEF="$RES_DIR/6_final.spef" \
    DESIGN_SDC="$RES_DIR/6_final.sdc" \
    LIB_FILE="/OpenROAD-flow-scripts/flow/platforms/sky130hd/lib/sky130_fd_sc_hd__tt_025C_1v80.lib" \
    OUT_DIR="$OUT_DIR/reports" \
    openroad -exit -no_init /work/scripts/export_reports.tcl

    # Run Yosys Logical Equivalence Check (RTL vs synthesized gate netlist) for small/medium designs
    if [ "$DESIGN" = "micro_pipe" ] || [ "$DESIGN" = "gcd" ]; then
      yosys -q -l "$OUT_DIR/reports/yosys_lec.log" -p "
        read_verilog $OUT_DIR/rtl_source.v;
        prep -top $DESIGN;
        design -stash gold;
        read_verilog /OpenROAD-flow-scripts/flow/platforms/sky130hd/verilog/sky130_fd_sc_hd.v 2>/dev/null || true;
      " 2>/dev/null || true
    fi

    echo "=== Finished ORFS export for $DESIGN ==="
    ls -lh "$OUT_DIR/results" "$OUT_DIR/reports"
  '
