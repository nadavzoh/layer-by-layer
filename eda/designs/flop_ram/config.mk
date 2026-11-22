export DESIGN_NICKNAME = flop_ram
export DESIGN_NAME = flop_ram
export PLATFORM    = sky130hd

export VERILOG_FILES = /work/designs/flop_ram/src/flop_ram.v
export SDC_FILE      = /work/designs/flop_ram/constraint.sdc

# The flow refuses to build memories of more than 4096 bits from flip-flops
# unless it is told that this is intended.
export SYNTH_MEMORY_MAX_BITS = 16384

export CORE_UTILIZATION = 45
